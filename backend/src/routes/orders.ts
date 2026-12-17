import { and, desc, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { materials, printOrderEvents, printOrders, users } from "../db/schema.js";
import { audit } from "../lib/audit.js";
import { requireAdmin, requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { findModelCard, canView, mustUuid } from "../lib/model-queries.js";
import { notifyAdmins, notifyUser } from "../lib/notify.js";
import { hasPaymentCover } from "../lib/payment-gate.js";

export const ORDER_STATUSES = ["requested", "quoted", "approved", "printing", "quality_check", "dispatched", "delivered", "cancelled", "rejected"] as const;
type OrderStatus = (typeof ORDER_STATUSES)[number];
const LABELS: Record<OrderStatus, string> = {
  requested: "Waiting for quotation", quoted: "Quotation ready", approved: "Approved", printing: "Printing", quality_check: "Quality check",
  dispatched: "Dispatched", delivered: "Delivered", cancelled: "Cancelled", rejected: "Declined",
};

const createSchema = z.object({
  modelId: z.string().uuid(),
  material: z.string().trim().min(1, "Choose a material.").max(80),
  color: z.string().trim().min(1, "Choose a colour.").max(40),
  quantity: z.number().int().min(1).max(1000),
  scalePercent: z.number().int().min(10).max(1000).default(100),
  notes: z.string().trim().max(1000).optional(),
  deliveryAddress: z.string().trim().min(10, "Enter your full delivery address.").max(500),
  phone: z.string().trim().min(7, "Enter a phone number we can reach you on.").max(30),
});

async function getOrderFor(id: string, user: { id: string; role: string }) {
  mustUuid(id, "Order");
  const [o] = await db.select().from(printOrders).where(eq(printOrders.id, id));
  if (!o || (o.customerId !== user.id && user.role !== "admin")) throw new HttpError(404, "Order not found.");
  return o;
}

async function move(o: { id: string; status: OrderStatus }, to: OrderStatus, actorId: string, note?: string, extra: Partial<typeof printOrders.$inferInsert> = {}) {
  await db.transaction(async (tx) => {
    await tx.update(printOrders).set({ status: to, updatedAt: new Date(), ...extra }).where(eq(printOrders.id, o.id));
    await tx.insert(printOrderEvents).values({ orderId: o.id, actorId, fromStatus: o.status, toStatus: to, note: note ?? null });
  });
}

export async function orderRoutes(app: FastifyInstance) {
  /** Active materials the admin has configured. The order form falls back to free text when none exist. */
  app.get("/materials", async () => {
    const rows = await db.select({ id: materials.id, name: materials.name, description: materials.description, colors: materials.colors })
      .from(materials).where(eq(materials.active, true)).orderBy(asc(materials.name));
    return { materials: rows };
  });

  app.post("/orders", { preHandler: requireUser, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = createSchema.parse(req.body);
    const m = await findModelCard(body.modelId);
    if (!m || !canView(m, req.user)) throw new HttpError(404, "Model not found.");
    const isOwner = m.ownerUsername === req.user!.username;
    if (!isOwner) {
      if (m.allowPrinting !== "anyone") throw new HttpError(403, "The creator has not allowed printing this model.");
      if (m.visibility !== "public" && m.visibility !== "unlisted") throw new HttpError(403, "This model cannot be ordered.");
    }
    const [o] = await db.insert(printOrders).values({
      customerId: req.user!.id, modelId: m.id, modelTitle: m.title, material: body.material, color: body.color,
      quantity: body.quantity, scalePercent: body.scalePercent, notes: body.notes || null,
      deliveryAddress: body.deliveryAddress, phone: body.phone,
    }).returning();
    await db.insert(printOrderEvents).values({ orderId: o!.id, actorId: req.user!.id, fromStatus: null, toStatus: "requested", note: "Order placed" });
    await notifyAdmins({ title: `New print order: ${m.title}`, body: `${body.quantity} × ${body.material}, ${body.color}`, link: `/admin/orders/${o!.id}` });
    return reply.code(201).send({ order: o });
  });

  app.get("/orders/mine", { preHandler: requireUser }, async (req) => {
    const rows = await db.select().from(printOrders).where(eq(printOrders.customerId, req.user!.id)).orderBy(desc(printOrders.createdAt));
    return { orders: rows, labels: LABELS };
  });

  app.get("/orders/:id", { preHandler: requireUser }, async (req) => {
    const o = await getOrderFor((req.params as { id: string }).id, req.user!);
    const events = await db.select({
      id: printOrderEvents.id, fromStatus: printOrderEvents.fromStatus, toStatus: printOrderEvents.toStatus,
      note: printOrderEvents.note, createdAt: printOrderEvents.createdAt, actor: users.username,
    }).from(printOrderEvents).leftJoin(users, eq(users.id, printOrderEvents.actorId))
      .where(eq(printOrderEvents.orderId, o.id)).orderBy(asc(printOrderEvents.createdAt));
    const [customer] = await db.select({ username: users.username, email: users.email }).from(users).where(eq(users.id, o.customerId));
    return { order: o, events, labels: LABELS, customer: req.user!.role === "admin" ? customer : undefined };
  });

  app.post("/orders/:id/approve", { preHandler: requireUser }, async (req) => {
    const o = await getOrderFor((req.params as { id: string }).id, req.user!);
    if (o.customerId !== req.user!.id) throw new HttpError(403, "Only the customer can approve.");
    if (o.status !== "quoted") throw new HttpError(400, "There is no quotation waiting for your approval.");
    await move(o, "approved", req.user!.id, "Customer approved the quotation");
    await notifyAdmins({ title: `Order approved: ${o.modelTitle}`, link: `/admin/orders/${o.id}` });
    return { ok: true };
  });

  app.post("/orders/:id/cancel", { preHandler: requireUser }, async (req) => {
    const o = await getOrderFor((req.params as { id: string }).id, req.user!);
    if (o.customerId !== req.user!.id) throw new HttpError(403, "Only the customer can cancel.");
    if (!["requested", "quoted", "approved"].includes(o.status)) throw new HttpError(400, "This order can no longer be cancelled here. Contact us.");
    await move(o, "cancelled", req.user!.id, "Customer cancelled");
    await notifyAdmins({ title: `Order cancelled: ${o.modelTitle}`, link: `/admin/orders/${o.id}` });
    return { ok: true };
  });

  // ---- admin ----
  app.get("/admin/orders", { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ status: z.enum(ORDER_STATUSES).optional() }).parse(req.query);
    const rows = await db.select({
      id: printOrders.id, modelTitle: printOrders.modelTitle, modelId: printOrders.modelId, status: printOrders.status,
      quantity: printOrders.quantity, material: printOrders.material, color: printOrders.color,
      quotedAmountPkr: printOrders.quotedAmountPkr, createdAt: printOrders.createdAt, customer: users.username,
    }).from(printOrders).innerJoin(users, eq(users.id, printOrders.customerId))
      .where(q.status ? eq(printOrders.status, q.status) : undefined).orderBy(desc(printOrders.createdAt)).limit(200);
    return { orders: rows, labels: LABELS };
  });

  app.post("/admin/orders/:id/quote", { preHandler: requireAdmin }, async (req) => {
    const o = await getOrderFor((req.params as { id: string }).id, req.user!);
    const body = z.object({ amountPkr: z.number().int().min(1).max(10_000_000), note: z.string().trim().max(1000).optional() }).parse(req.body);
    if (!["requested", "quoted"].includes(o.status)) throw new HttpError(400, "A quotation can only be set before the customer approves.");
    await move(o, "quoted", req.user!.id, body.note, { quotedAmountPkr: body.amountPkr, quoteNote: body.note ?? null });
    await audit(req.user!.id, "order.quote", "order", o.id, { amountPkr: body.amountPkr });
    await notifyUser(o.customerId, { title: `Quotation ready: ${o.modelTitle}`, body: `PKR ${body.amountPkr.toLocaleString("en-PK")}. Review and approve it in your studio.`, link: `/orders/${o.id}` });
    return { ok: true };
  });

  app.post("/admin/orders/:id/status", { preHandler: requireAdmin }, async (req) => {
    const o = await getOrderFor((req.params as { id: string }).id, req.user!);
    const body = z.object({ status: z.enum(["printing", "quality_check", "dispatched", "delivered", "cancelled", "rejected"]), note: z.string().trim().max(1000).optional(), skipPaymentCheck: z.boolean().optional() }).parse(req.body);
    if (["printing", "quality_check", "dispatched", "delivered"].includes(body.status) && !["approved", "printing", "quality_check", "dispatched"].includes(o.status)) {
      throw new HttpError(400, "The customer must approve the quotation before production.");
    }
    if (body.status === "printing" && o.status === "approved") {
      if (body.skipPaymentCheck) await audit(req.user!.id, "order.skip_payment_check", "order", o.id);
      else if (!(await hasPaymentCover({ orderId: o.id }))) throw new HttpError(400, "No confirmed payment yet. Confirm the customer's payment first, or skip the check for this order.");
    }
    await move(o, body.status, req.user!.id, body.note);
    await audit(req.user!.id, "order.status", "order", o.id, { from: o.status, to: body.status });
    await notifyUser(o.customerId, { title: `${o.modelTitle}: ${LABELS[body.status]}`, body: body.note, link: `/orders/${o.id}` });
    return { ok: true };
  });

  app.get("/admin/materials", { preHandler: requireAdmin }, async () => ({
    materials: await db.select().from(materials).orderBy(asc(materials.name)),
  }));

  app.post("/admin/materials", { preHandler: requireAdmin }, async (req, reply) => {
    const body = z.object({
      name: z.string().trim().min(2).max(60), description: z.string().trim().max(300).optional(),
      colors: z.array(z.string().trim().min(1).max(30)).max(30).default([]),
    }).parse(req.body);
    try {
      const [m] = await db.insert(materials).values({ name: body.name, description: body.description || null, colors: body.colors }).returning();
      await audit(req.user!.id, "material.create", "material", m!.id);
      return reply.code(201).send({ material: m });
    } catch (err) {
      const e = err as { code?: string; cause?: { code?: string } };
      if (e.code === "23505" || e.cause?.code === "23505") throw new HttpError(409, "A material with this name already exists.", "name");
      throw err;
    }
  });

  app.post("/admin/materials/:id/active", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Material");
    const body = z.object({ active: z.boolean() }).parse(req.body);
    await db.update(materials).set({ active: body.active, updatedAt: new Date() }).where(eq(materials.id, id));
    await audit(req.user!.id, body.active ? "material.enable" : "material.disable", "material", id);
    return { ok: true };
  });
}
