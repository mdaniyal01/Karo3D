import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { challengeSubmissions, challengeVotes, challenges, models, users } from "../db/schema.js";
import { audit } from "../lib/audit.js";
import { requireAdmin, requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { mustUuid } from "../lib/model-queries.js";
import { notifyUser } from "../lib/notify.js";

const state = (c: { startsAt: Date; endsAt: Date }) => {
  const now = Date.now();
  return now < c.startsAt.getTime() ? "upcoming" : now <= c.endsAt.getTime() ? "open" : "closed";
};

async function getChallenge(id: string) {
  const [c] = await db.select().from(challenges).where(eq(challenges.id, mustUuid(id, "Challenge")));
  if (!c) throw new HttpError(404, "Challenge not found.");
  return c;
}

export async function challengeRoutes(app: FastifyInstance) {
  app.get("/challenges", async () => {
    const rows = await db.select({
      id: challenges.id, title: challenges.title, brief: challenges.brief, prize: challenges.prize, startsAt: challenges.startsAt,
      endsAt: challenges.endsAt, winnerSubmissionId: challenges.winnerSubmissionId,
      submissions: sql<number>`(select count(*)::int from challenge_submissions s where s.challenge_id = ${challenges.id})`,
    }).from(challenges).orderBy(desc(challenges.startsAt)).limit(100);
    return { challenges: rows.map((c) => ({ ...c, state: state(c) })) };
  });

  app.get("/challenges/:id", async (req) => {
    const c = await getChallenge((req.params as { id: string }).id);
    const subs = await db.select({
      id: challengeSubmissions.id, modelId: models.id, slug: models.slug, title: models.title, creator: users.username, creatorId: users.id,
      hasPreview: sql<boolean>`exists(select 1 from model_files f where f.model_id = ${models.id} and f.kind = 'preview_glb')`,
      votes: sql<number>`(select count(*)::int from challenge_votes v where v.submission_id = ${challengeSubmissions.id})`,
      voted: req.user ? sql<boolean>`exists(select 1 from challenge_votes v where v.submission_id = ${challengeSubmissions.id} and v.user_id = ${req.user.id})` : sql<boolean>`false`,
    }).from(challengeSubmissions)
      .innerJoin(models, eq(models.id, challengeSubmissions.modelId)).innerJoin(users, eq(users.id, challengeSubmissions.userId))
      .where(and(eq(challengeSubmissions.challengeId, c.id), eq(models.visibility, "public"), eq(models.hiddenByAdmin, false)))
      .orderBy(asc(challengeSubmissions.createdAt));
    const sorted = [...subs].sort((a, b) => b.votes - a.votes);
    return {
      challenge: { ...c, state: state(c) },
      submissions: sorted.map(({ creatorId, ...s }) => ({ ...s, isMine: req.user?.id === creatorId, isWinner: c.winnerSubmissionId === s.id })),
    };
  });

  app.post("/challenges/:id/submit", { preHandler: requireUser }, async (req, reply) => {
    const c = await getChallenge((req.params as { id: string }).id);
    if (state(c) !== "open") throw new HttpError(400, "This challenge is not open for entries.");
    const { modelId } = z.object({ modelId: z.string().uuid() }).parse(req.body);
    const [m] = await db.select().from(models).where(eq(models.id, modelId));
    if (!m || m.ownerId !== req.user!.id) throw new HttpError(404, "Model not found.");
    if (m.visibility !== "public" || m.hiddenByAdmin) throw new HttpError(400, "Publish the model first. Only public models can enter.");
    try {
      const [s] = await db.insert(challengeSubmissions).values({ challengeId: c.id, modelId, userId: req.user!.id }).returning();
      return reply.code(201).send({ submission: s });
    } catch (e) {
      const code = (e as { code?: string; cause?: { code?: string } });
      if (code.code === "23505" || code.cause?.code === "23505") throw new HttpError(409, "You have already entered this challenge.");
      throw e;
    }
  });

  for (const method of ["POST", "DELETE"] as const) {
    app.route({
      method, url: "/challenges/:id/vote", preHandler: requireUser, config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
      handler: async (req) => {
        const c = await getChallenge((req.params as { id: string }).id);
        if (state(c) !== "open") throw new HttpError(400, "Voting is only open while the challenge is open.");
        const { submissionId } = z.object({ submissionId: z.string().uuid() }).parse(req.body);
        const [s] = await db.select().from(challengeSubmissions).where(and(eq(challengeSubmissions.id, submissionId), eq(challengeSubmissions.challengeId, c.id)));
        if (!s) throw new HttpError(404, "Entry not found.");
        if (s.userId === req.user!.id) throw new HttpError(400, "You cannot vote for your own entry.");
        if (method === "POST") await db.insert(challengeVotes).values({ submissionId, userId: req.user!.id }).onConflictDoNothing();
        else await db.delete(challengeVotes).where(and(eq(challengeVotes.submissionId, submissionId), eq(challengeVotes.userId, req.user!.id)));
        return { ok: true };
      },
    });
  }

  // ---- admin ----
  app.post("/admin/challenges", { preHandler: requireAdmin }, async (req, reply) => {
    const b = z.object({
      title: z.string().trim().min(3).max(120), brief: z.string().trim().min(10).max(3000), prize: z.string().trim().max(200).optional(),
      startsAt: z.coerce.date(), endsAt: z.coerce.date(),
    }).refine((v) => v.endsAt > v.startsAt, { message: "The end must be after the start." }).parse(req.body);
    const [c] = await db.insert(challenges).values({ ...b, prize: b.prize || null, createdBy: req.user!.id }).returning();
    await audit(req.user!.id, "challenge.create", "challenge", c!.id);
    return reply.code(201).send({ challenge: c });
  });

  app.delete("/admin/challenges/:id", { preHandler: requireAdmin }, async (req) => {
    const c = await getChallenge((req.params as { id: string }).id);
    await db.delete(challenges).where(eq(challenges.id, c.id));
    await audit(req.user!.id, "challenge.delete", "challenge", c.id);
    return { ok: true };
  });

  app.post("/admin/challenges/:id/winner", { preHandler: requireAdmin }, async (req) => {
    const c = await getChallenge((req.params as { id: string }).id);
    if (state(c) !== "closed") throw new HttpError(400, "Pick a winner after the challenge has ended.");
    const { submissionId } = z.object({ submissionId: z.string().uuid() }).parse(req.body);
    const [s] = await db.select().from(challengeSubmissions).where(and(eq(challengeSubmissions.id, submissionId), eq(challengeSubmissions.challengeId, c.id)));
    if (!s) throw new HttpError(404, "Entry not found.");
    await db.update(challenges).set({ winnerSubmissionId: s.id }).where(eq(challenges.id, c.id));
    await audit(req.user!.id, "challenge.winner", "challenge", c.id, { submissionId });
    await notifyUser(s.userId, { title: `You won: ${c.title}`, body: c.prize ?? undefined, link: `/challenges/${c.id}` });
    return { ok: true };
  });
}
