import { desc, eq, ilike, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { adminActions, models, reports, sessions, users } from "../db/schema.js";
import { audit } from "../lib/audit.js";
import { requireAdmin } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { createResetLink } from "../lib/reset.js";
import { cardSelect, mustUuid } from "../lib/model-queries.js";

export async function adminRoutes(app: FastifyInstance) {
  app.get("/admin/stats", { preHandler: requireAdmin }, async () => {
    const [counts] = await db.select({
      users: sql<number>`(select count(*)::int from users)`,
      models: sql<number>`(select count(*)::int from models)`,
      publicModels: sql<number>`(select count(*)::int from models where visibility = 'public' and hidden_by_admin = false)`,
      openReports: sql<number>`(select count(*)::int from reports where status = 'open')`,
      newRequests: sql<number>`(select count(*)::int from custom_requests where status = 'new')`,
      activeRequests: sql<number>`(select count(*)::int from custom_requests where status not in ('delivered','cancelled'))`,
      ordersAwaitingQuote: sql<number>`(select count(*)::int from print_orders where status = 'requested')`,
      activeOrders: sql<number>`(select count(*)::int from print_orders where status not in ('delivered','cancelled','rejected'))`,
      deliveredRevenuePkr: sql<number>`(select coalesce(sum(quoted_amount_pkr),0)::int from print_orders where status = 'delivered') + (select coalesce(sum(quoted_amount_pkr),0)::int from custom_requests where status = 'delivered')`,
    }).from(sql`(select 1) x`);
    return { stats: counts };
  });

  app.get("/admin/users", { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ q: z.string().trim().max(80).optional() }).parse(req.query);
    const like = q.q ? `%${q.q.replace(/[%_]/g, "")}%` : null;
    const rows = await db.select({
      id: users.id, email: users.email, username: users.username, role: users.role, status: users.status, createdAt: users.createdAt,
    }).from(users).where(like ? or(ilike(users.email, like), ilike(users.username, like)) : undefined).orderBy(desc(users.createdAt)).limit(200);
    return { users: rows };
  });

  app.post("/admin/users/:id", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "User");
    const body = z.object({ status: z.enum(["active", "suspended"]).optional(), role: z.enum(["user", "designer", "admin"]).optional() }).parse(req.body);
    if (id === req.user!.id) throw new HttpError(400, "You cannot change your own role or status.");
    const set: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (body.status) set.status = body.status;
    if (body.role) set.role = body.role;
    const res = await db.update(users).set(set).where(eq(users.id, id)).returning({ id: users.id });
    if (!res.length) throw new HttpError(404, "User not found.");
    if (body.status === "suspended") await db.delete(sessions).where(eq(sessions.userId, id));
    await audit(req.user!.id, "user.update", "user", id, body);
    return { ok: true };
  });

  /** For when email is not set up: the admin sends the link to the user (for example on WhatsApp). */
  app.post("/admin/users/:id/reset-link", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "User");
    const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, id));
    if (!u) throw new HttpError(404, "User not found.");
    await audit(req.user!.id, "user.reset_link", "user", id);
    return { url: await createResetLink(id) };
  });

  app.get("/admin/models", { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ filter: z.enum(["all", "hidden", "featured"]).default("all") }).parse(req.query);
    const where = q.filter === "hidden" ? eq(models.hiddenByAdmin, true) : q.filter === "featured" ? eq(models.featured, true) : undefined;
    const rows = await db.select(cardSelect).from(models).innerJoin(users, eq(users.id, models.ownerId)).where(where).orderBy(desc(models.createdAt)).limit(200);
    return { models: rows };
  });

  app.post("/admin/models/:id", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Model");
    const body = z.object({ hidden: z.boolean().optional(), featured: z.boolean().optional() }).parse(req.body);
    const set: Partial<typeof models.$inferInsert> = {};
    if (body.hidden !== undefined) set.hiddenByAdmin = body.hidden;
    if (body.featured !== undefined) set.featured = body.featured;
    const res = await db.update(models).set(set).where(eq(models.id, id)).returning({ id: models.id });
    if (!res.length) throw new HttpError(404, "Model not found.");
    await audit(req.user!.id, "model.update", "model", id, body);
    return { ok: true };
  });

  app.get("/admin/reports", { preHandler: requireAdmin }, async () => {
    const rows = await db.select({
      id: reports.id, reason: reports.reason, details: reports.details, status: reports.status, createdAt: reports.createdAt,
      modelId: reports.modelId, commentId: reports.commentId, reporter: users.username,
      modelTitle: sql<string | null>`(select title from models where id = ${reports.modelId})`,
      modelSlug: sql<string | null>`(select slug from models where id = ${reports.modelId})`,
    }).from(reports).leftJoin(users, eq(users.id, reports.reporterId)).orderBy(desc(reports.createdAt)).limit(200);
    return { reports: rows };
  });

  app.post("/admin/reports/:id", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Report");
    const body = z.object({ status: z.enum(["resolved", "dismissed"]) }).parse(req.body);
    await db.update(reports).set({ status: body.status }).where(eq(reports.id, id));
    await audit(req.user!.id, `report.${body.status}`, "report", id);
    return { ok: true };
  });

  app.get("/admin/audit", { preHandler: requireAdmin }, async () => {
    const rows = await db.select({
      id: adminActions.id, action: adminActions.action, targetType: adminActions.targetType, targetId: adminActions.targetId,
      meta: adminActions.meta, createdAt: adminActions.createdAt, admin: users.username,
    }).from(adminActions).leftJoin(users, eq(users.id, adminActions.adminId)).orderBy(desc(adminActions.createdAt)).limit(100);
    return { actions: rows };
  });
}
