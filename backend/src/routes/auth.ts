import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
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
