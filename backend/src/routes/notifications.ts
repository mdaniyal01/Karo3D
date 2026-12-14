import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { db } from "../db/client.js";
import { notifications } from "../db/schema.js";
import { requireUser } from "../lib/guards.js";
import { mustUuid } from "../lib/model-queries.js";

export async function notificationRoutes(app: FastifyInstance) {
  app.get("/notifications", { preHandler: requireUser }, async (req) => {
    const rows = await db.select().from(notifications).where(eq(notifications.userId, req.user!.id)).orderBy(desc(notifications.createdAt)).limit(30);
    const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications)
      .where(and(eq(notifications.userId, req.user!.id), isNull(notifications.readAt)));
    return { notifications: rows, unread: n };
  });

  app.post("/notifications/read-all", { preHandler: requireUser }, async (req) => {
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, req.user!.id), isNull(notifications.readAt)));
    return { ok: true };
  });

  app.post("/notifications/:id/read", { preHandler: requireUser }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Notification");
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.userId, req.user!.id)));
    return { ok: true };
  });
}
