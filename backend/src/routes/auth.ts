import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, gt, isNull } from "drizzle-orm";
import { db } from "../db/client.js";
import { passwordResets, sessions, users } from "../db/schema.js";
import { requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { sendMail } from "../lib/mail.js";
import { createResetLink, hashResetToken } from "../lib/reset.js";
import { DUMMY_HASH_PROMISE, hashPassword, verifyPassword } from "../lib/password.js";
import { createSession, destroySession, getSessionUser } from "../lib/session.js";

const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  username: z.string().trim().toLowerCase()
    .regex(/^[a-z0-9_]{3,24}$/, "Use 3 to 24 letters, numbers or underscores."),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

type PgError = { code?: string; constraint_name?: string; cause?: PgError };

function uniqueViolation(err: unknown): string | null {
  const e = err as PgError;
  const pg = e?.code === "23505" ? e : e?.cause?.code === "23505" ? e.cause : null;
  return pg ? (pg.constraint_name ?? "") : null;
}

const strictLimit = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/signup", strictLimit, async (req, reply) => {
    const body = signupSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);
    try {
      const [created] = await db.insert(users).values({
        email: body.email, username: body.username, passwordHash,
      }).returning({ id: users.id, email: users.email, username: users.username, displayName: users.displayName, role: users.role });
      if (!created) throw new Error("User insert returned no row");
      await createSession(created.id, req, reply);
      return reply.code(201).send({ user: created });
    } catch (err) {
      const constraint = uniqueViolation(err);
      if (constraint !== null) {
        const field = constraint.includes("username") ? "username" : "email";
        return reply.code(409).send({
          error: "conflict", field,
          message: field === "username" ? "That username is taken." : "An account with this email already exists.",
        });
      }
      throw err;
    }
  });

  app.post("/auth/login", strictLimit, async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const [row] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
    const ok = await verifyPassword(body.password, row?.passwordHash ?? (await DUMMY_HASH_PROMISE));
    if (!row || !ok) {
      return reply.code(401).send({ error: "invalid_credentials", message: "Incorrect email or password." });
    }
    if (row.status !== "active") {
      return reply.code(403).send({ error: "suspended", message: "This account is suspended." });
    }
    await createSession(row.id, req, reply);
    return {
      user: { id: row.id, email: row.email, username: row.username, displayName: row.displayName, role: row.role },
    };
  });

  /** Always answers the same way so it cannot be used to find out which emails have accounts. */
  app.post("/auth/forgot", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req) => {
    const { email } = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).parse(req.body);
    const [u] = await db.select({ id: users.id, status: users.status }).from(users).where(eq(users.email, email)).limit(1);
    if (u && u.status === "active") {
      const link = await createResetLink(u.id);
      await sendMail({ to: email, subject: "Reset your Karo3D password", text: `Use this link to choose a new password. It works for one hour.\n\n${link}\n\nIf you did not ask for this, ignore this email.` });
    }
    return { ok: true };
  });

  app.post("/auth/reset", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const body = z.object({ token: z.string().min(20).max(100), password: signupSchema.shape.password }).parse(req.body);
    const id = hashResetToken(body.token);
    const [r] = await db.select().from(passwordResets).where(and(eq(passwordResets.id, id), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())));
    if (!r) throw new HttpError(400, "This reset link is invalid or has expired. Ask for a new one.");
    const passwordHash = await hashPassword(body.password);
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, r.userId));
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, id));
      await tx.delete(sessions).where(eq(sessions.userId, r.userId));
    });
    return { ok: true };
  });

  app.post("/auth/change-password", { preHandler: requireUser, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = z.object({ currentPassword: z.string().min(1).max(128), newPassword: signupSchema.shape.password }).parse(req.body);
    const [u] = await db.select().from(users).where(eq(users.id, req.user!.id));
    if (!u || !(await verifyPassword(body.currentPassword, u.passwordHash))) throw new HttpError(400, "Your current password is not correct.", "currentPassword");
    await db.update(users).set({ passwordHash: await hashPassword(body.newPassword), updatedAt: new Date() }).where(eq(users.id, u.id));
    await db.delete(sessions).where(eq(sessions.userId, u.id)); // sign out everywhere, including this device
    reply.clearCookie("karo3d_session", { path: "/" });
    return { ok: true };
  });

  app.post("/auth/logout", async (req, reply) => {
    await destroySession(req, reply);
    return { ok: true };
  });

  /** Returns { user: null } instead of 401 so the website can check login state quietly. */
  app.get("/auth/me", { config: { rateLimit: false } }, async (req) => {
    const user = await getSessionUser(req);
    return { user: user ? { id: user.id, email: user.email, username: user.username, displayName: user.displayName, role: user.role } : null };
  });
}
