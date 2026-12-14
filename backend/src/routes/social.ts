import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { comments, follows, modelBookmarks, modelLikes, models, reports, users } from "../db/schema.js";
import { requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { cardSelect, mustUuid, requirePublicModel, requireViewableModel } from "../lib/model-queries.js";
import { notifyUser } from "../lib/notify.js";

const writeLimit = { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } };

export async function socialRoutes(app: FastifyInstance) {
  for (const [path, table] of [["like", modelLikes], ["bookmark", modelBookmarks]] as const) {
    app.post(`/models/:id/${path}`, { preHandler: requireUser, ...writeLimit }, async (req) => {
      const m = await requirePublicModel(mustUuid((req.params as { id: string }).id, "Model"));
      await db.insert(table).values({ userId: req.user!.id, modelId: m.id }).onConflictDoNothing();
      return { ok: true };
    });
    app.delete(`/models/:id/${path}`, { preHandler: requireUser, ...writeLimit }, async (req) => {
      const id = mustUuid((req.params as { id: string }).id, "Model");
      await db.delete(table).where(and(eq(table.userId, req.user!.id), eq(table.modelId, id)));
      return { ok: true };
    });
  }

  app.get("/models/:id/comments", async (req) => {
    const m = await requireViewableModel(mustUuid((req.params as { id: string }).id, "Model"), req.user);
    const rows = await db.select({
      id: comments.id, body: comments.body, parentId: comments.parentId, createdAt: comments.createdAt,
      username: users.username, userId: users.id,
    }).from(comments).innerJoin(users, eq(users.id, comments.userId))
      .where(and(eq(comments.modelId, m.id), isNull(comments.deletedAt))).orderBy(comments.createdAt).limit(300);
    return { comments: rows };
  });

  app.post("/models/:id/comments", { preHandler: requireUser, ...writeLimit }, async (req, reply) => {
    const m = await requirePublicModel(mustUuid((req.params as { id: string }).id, "Model"));
    const body = z.object({ body: z.string().trim().min(1, "Write a comment first.").max(1000), parentId: z.string().uuid().optional() }).parse(req.body);
    if (body.parentId) {
      const [parent] = await db.select({ id: comments.id }).from(comments).where(and(eq(comments.id, body.parentId), eq(comments.modelId, m.id)));
      if (!parent) throw new HttpError(400, "The comment you are replying to no longer exists.");
    }
    const [c] = await db.insert(comments).values({ modelId: m.id, userId: req.user!.id, body: body.body, parentId: body.parentId ?? null })
      .returning({ id: comments.id, body: comments.body, parentId: comments.parentId, createdAt: comments.createdAt });
    if (m.ownerUsername !== req.user!.username) {
      const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.username, m.ownerUsername));
      if (owner) await notifyUser(owner.id, { title: `@${req.user!.username} commented on ${m.title}`, body: body.body.slice(0, 140), link: `/models/${m.slug}` });
    }
    return reply.code(201).send({ comment: { ...c, username: req.user!.username, userId: req.user!.id } });
  });

  app.delete("/comments/:id", { preHandler: requireUser }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Comment");
    const [c] = await db.select({ userId: comments.userId }).from(comments).where(eq(comments.id, id));
    if (!c || (c.userId !== req.user!.id && req.user!.role !== "admin")) throw new HttpError(404, "Comment not found.");
    await db.update(comments).set({ deletedAt: new Date() }).where(eq(comments.id, id));
    return { ok: true };
  });

  app.get("/users/:username", async (req) => {
    const username = (req.params as { username: string }).username.toLowerCase();
    const [u] = await db.select({ id: users.id, username: users.username, displayName: users.displayName, createdAt: users.createdAt, status: users.status })
      .from(users).where(eq(users.username, username));
    if (!u || u.status !== "active") throw new HttpError(404, "Creator not found.");
    const published = await db.select(cardSelect).from(models).innerJoin(users, eq(users.id, models.ownerId))
      .where(and(eq(models.ownerId, u.id), eq(models.visibility, "public"), eq(models.hiddenByAdmin, false)))
      .orderBy(desc(models.publishedAt));
    const [counts] = await db.select({
      followers: sql<number>`(select count(*)::int from follows where following_id = ${u.id})`,
      following: sql<number>`(select count(*)::int from follows where follower_id = ${u.id})`,
      totalLikes: sql<number>`(select count(*)::int from model_likes l join models m on m.id = l.model_id where m.owner_id = ${u.id} and m.visibility = 'public')`,
    }).from(sql`(select 1) x`);
    let isFollowing = false;
    if (req.user) {
      const [f] = await db.select({ n: sql<number>`1` }).from(follows).where(and(eq(follows.followerId, req.user.id), eq(follows.followingId, u.id)));
      isFollowing = !!f;
    }
    return {
      creator: { username: u.username, displayName: u.displayName, joinedAt: u.createdAt, ...counts },
      models: published, isFollowing, isSelf: req.user?.id === u.id,
    };
  });

  app.post("/users/:username/follow", { preHandler: requireUser, ...writeLimit }, async (req) => {
    const username = (req.params as { username: string }).username.toLowerCase();
    const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.username, username), eq(users.status, "active")));
    if (!u) throw new HttpError(404, "Creator not found.");
    if (u.id === req.user!.id) throw new HttpError(400, "You cannot follow yourself.");
    const res = await db.insert(follows).values({ followerId: req.user!.id, followingId: u.id }).onConflictDoNothing().returning({ f: follows.followerId });
    if (res.length) await notifyUser(u.id, { title: `@${req.user!.username} started following you`, link: `/u/${req.user!.username}` });
    return { ok: true };
  });

  app.delete("/users/:username/follow", { preHandler: requireUser, ...writeLimit }, async (req) => {
    const username = (req.params as { username: string }).username.toLowerCase();
    const [u] = await db.select({ id: users.id }).from(users).where(eq(users.username, username));
    if (u) await db.delete(follows).where(and(eq(follows.followerId, req.user!.id), eq(follows.followingId, u.id)));
    return { ok: true };
  });

  app.post("/reports", { preHandler: requireUser, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = z.object({
      modelId: z.string().uuid().optional(), commentId: z.string().uuid().optional(),
      reason: z.enum(["copyright", "inappropriate", "spam", "other"]), details: z.string().trim().max(1000).optional(),
    }).refine((b) => b.modelId || b.commentId, { message: "Choose what you are reporting." }).parse(req.body);
    await db.insert(reports).values({ reporterId: req.user!.id, modelId: body.modelId ?? null, commentId: body.commentId ?? null, reason: body.reason, details: body.details ?? null });
    return reply.code(201).send({ ok: true });
  });
}
