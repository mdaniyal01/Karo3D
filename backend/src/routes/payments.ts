import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { customRequests, payments, printOrders, settings, users } from "../db/schema.js";
import { audit } from "../lib/audit.js";
import { requireAdmin, requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { mustUuid } from "../lib/model-queries.js";
import { notifyAdmins, notifyUser } from "../lib/notify.js";

const INSTRUCTIONS_KEY = "payment_instructions";
const METHODS = ["bank_transfer", "jazzcash", "easypaisa", "cash_on_delivery"] as const;

const createSchema = z.object({
  orderId: z.string().uuid().optional(),
  requestId: z.string().uuid().optional(),
  method: z.enum(METHODS),
  reference: z.string().trim().min(3, "Enter the transaction ID or reference.").max(100),
  note: z.string().trim().max(300).optional(),
}).refine((b) => !!b.orderId !== !!b.requestId, { message: "Choose an order or a request." });

export async function paymentRoutes(app: FastifyInstance) {
  app.get("/payment-info", { preHandler: requireUser }, async () => {
    const [row] = await db.select().from(settings).where(eq(settings.key, INSTRUCTIONS_KEY));
    return { instructions: row?.value ?? null };
  });

  app.post("/payments", { preHandler: requireUser, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = createSchema.parse(req.body);
    let amount: number | null;
    let title: string;
    if (body.orderId) {
      const [o] = await db.select().from(printOrders).where(eq(printOrders.id, body.orderId));
      if (!o || o.customerId !== req.user!.id) throw new HttpError(404, "Order not found.");
      if (o.status !== "approved") throw new HttpError(400, "Payment opens after you approve the quotation.");
      amount = o.quotedAmountPkr; title = o.modelTitle;
    } else {
      const [r] = await db.select().from(customRequests).where(eq(customRequests.id, body.requestId!));
      if (!r || r.customerId !== req.user!.id) throw new HttpError(404, "Request not found.");
      if (r.status !== "approved") throw new HttpError(400, "Payment opens after you approve the quotation.");
      amount = r.quotedAmountPkr; title = r.title;
    }
    if (!amount) throw new HttpError(400, "This item has no quotation yet.");
    const target = body.orderId ? eq(payments.orderId, body.orderId) : eq(payments.requestId, body.requestId!);
    const [open] = await db.select({ id: payments.id }).from(payments).where(and(target, inArray(payments.status, ["pending", "confirmed"])));
    if (open) throw new HttpError(409, "A payment is already recorded for this item.");
    const [p] = await db.insert(payments).values({
      customerId: req.user!.id, orderId: body.orderId ?? null, requestId: body.requestId ?? null, amountPkr: amount,
      method: body.method, reference: body.reference, note: body.note || null,
    }).returning();
    await notifyAdmins({
      title: `Payment to verify: ${title}`, body: `PKR ${amount.toLocaleString("en-PK")} by ${body.method.replace("_", " ")}, ref ${body.reference}`,
      link: "/admin/payments",
    });
    return reply.code(201).send({ payment: p });
  });

  app.get("/payments", { preHandler: requireUser }, async (req) => {
    const q = z.object({ orderId: z.string().uuid().optional(), requestId: z.string().uuid().optional() }).refine((v) => !!v.orderId !== !!v.requestId).parse(req.query);
    const own = req.user!.role === "admin" ? undefined : eq(payments.customerId, req.user!.id);
    const target = q.orderId ? eq(payments.orderId, q.orderId) : eq(payments.requestId, q.requestId!);
    const rows = await db.select({
      id: payments.id, amountPkr: payments.amountPkr, method: payments.method, reference: payments.reference, status: payments.status,
      reviewNote: payments.reviewNote, createdAt: payments.createdAt,
    }).from(payments).where(and(target, own)).orderBy(desc(payments.createdAt));
    return { payments: rows };
  });

  // ---- admin ----
  app.get("/admin/payments", { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ status: z.enum(["pending", "confirmed", "rejected", "refunded"]).optional() }).parse(req.query);
    const rows = await db.select({
      id: payments.id, amountPkr: payments.amountPkr, method: payments.method, reference: payments.reference, note: payments.note,
      status: payments.status, createdAt: payments.createdAt, customer: users.username, orderId: payments.orderId, requestId: payments.requestId,
      title: sql<string>`coalesce((select model_title from print_orders where id = ${payments.orderId}), (select title from custom_requests where id = ${payments.requestId}))`,
    }).from(payments).innerJoin(users, eq(users.id, payments.customerId))
      .where(q.status ? eq(payments.status, q.status) : undefined).orderBy(desc(payments.createdAt)).limit(200);
    return { payments: rows };
  });

  app.post("/admin/payments/:id", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Payment");
    const body = z.object({ action: z.enum(["confirm", "reject", "refund"]), note: z.string().trim().max(300).optional() }).parse(req.body);
    const [p] = await db.select().from(payments).where(eq(payments.id, id));
    if (!p) throw new HttpError(404, "Payment not found.");
    const next = { confirm: "confirmed", reject: "rejected", refund: "refunded" }[body.action] as "confirmed" | "rejected" | "refunded";
    const allowedFrom = body.action === "refund" ? ["confirmed"] : ["pending"];
    if (!allowedFrom.includes(p.status)) throw new HttpError(400, `A ${p.status} payment cannot be ${next}.`);
    await db.update(payments).set({ status: next, reviewedBy: req.user!.id, reviewedAt: new Date(), reviewNote: body.note ?? null }).where(eq(payments.id, id));
    await audit(req.user!.id, `payment.${body.action}`, "payment", id, { amountPkr: p.amountPkr });
    await notifyUser(p.customerId, {
      title: next === "confirmed" ? "Payment confirmed" : next === "rejected" ? "Payment could not be verified" : "Payment refunded",
      body: body.note ?? `PKR ${p.amountPkr.toLocaleString("en-PK")}`, link: p.orderId ? `/orders/${p.orderId}` : `/requests/${p.requestId}`,
    });
    return { ok: true };
  });

  app.get("/admin/settings/payment-instructions", { preHandler: requireAdmin }, async () => {
    const [row] = await db.select().from(settings).where(eq(settings.key, INSTRUCTIONS_KEY));
    return { instructions: row?.value ?? "" };
  });

  app.put("/admin/settings/payment-instructions", { preHandler: requireAdmin }, async (req) => {
    const body = z.object({ instructions: z.string().trim().max(2000) }).parse(req.body);
    await db.insert(settings).values({ key: INSTRUCTIONS_KEY, value: body.instructions })
      .onConflictDoUpdate({ target: settings.key, set: { value: body.instructions, updatedAt: new Date() } });
    await audit(req.user!.id, "settings.payment_instructions", "settings", INSTRUCTIONS_KEY);
    return { ok: true };
  });

  app.get("/admin/finance", { preHandler: requireAdmin }, async () => {
    const [t] = await db.execute<{ confirmed: number; refunded: number; pending_count: number; pending_total: number }>(sql`
      select coalesce(sum(amount_pkr) filter (where status = 'confirmed'), 0)::int as confirmed,
             coalesce(sum(amount_pkr) filter (where status = 'refunded'), 0)::int as refunded,
             (count(*) filter (where status = 'pending'))::int as pending_count,
             coalesce(sum(amount_pkr) filter (where status = 'pending'), 0)::int as pending_total
      from payments`);
    const byMonth = await db.execute<{ month: string; total: number }>(sql`
      select to_char(date_trunc('month', reviewed_at), 'YYYY-MM') as month, sum(amount_pkr)::int as total
      from payments where status = 'confirmed' group by 1 order by 1 desc limit 12`);
    const byMethod = await db.execute<{ method: string; total: number; count: number }>(sql`
      select method::text as method, sum(amount_pkr)::int as total, count(*)::int as count
      from payments where status = 'confirmed' group by 1 order by 2 desc`);
    return {
      confirmedPkr: t!.confirmed, refundedPkr: t!.refunded, netPkr: t!.confirmed, pendingCount: t!.pending_count, pendingPkr: t!.pending_total,
      byMonth: [...byMonth], byMethod: [...byMethod],
    };
  });
}
