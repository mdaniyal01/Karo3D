import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { customRequestEvents, customRequestFiles, customRequests, users } from "../db/schema.js";
import { ATTACHMENT_EXTS, extOf, mimeFor, validateContent } from "../lib/files.js";
import { requireAdmin, requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { mustUuid } from "../lib/model-queries.js";
import { notifyAdmins, notifyUser } from "../lib/notify.js";
import { hasPaymentCover } from "../lib/payment-gate.js";
import { audit } from "../lib/audit.js";
import { storage } from "../lib/storage.js";
import { LIMITS, sendStored, takeUpload } from "../lib/uploads.js";

export const REQUEST_STATUSES = [
  "new", "under_review", "design_in_progress", "preview_sent", "quotation_sent", "awaiting_approval",
  "approved", "manufacturing", "quality_check", "dispatched", "delivered", "cancelled",
] as const;
type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_LABELS: Record<RequestStatus, string> = {
  new: "New", under_review: "Under review", design_in_progress: "Design in progress", preview_sent: "Preview sent",
  quotation_sent: "Quotation sent", awaiting_approval: "Awaiting your approval", approved: "Approved",
  manufacturing: "Manufacturing", quality_check: "Quality check", dispatched: "Dispatched", delivered: "Delivered", cancelled: "Cancelled",
};

const MAX_FILES = 8;

const createSchema = z.object({
  title: z.string().trim().min(3, "Give your request a short title.").max(120),
  description: z.string().trim().min(10, "Describe what you want made (at least 10 characters).").max(5000),
  intendedUse: z.string().trim().max(300).optional(),
  dimensionsNote: z.string().trim().max(300).optional(),
  materialNote: z.string().trim().max(300).optional(),
  quantity: z.coerce.number().int().min(1).max(10000).default(1),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.").optional().or(z.literal("")),
  deliveryAddress: z.string().trim().max(500).optional(),
  phone: z.string().trim().max(30).optional(),
});

async function getRequestFor(id: string, user: { id: string; role: string }) {
  mustUuid(id, "Request");
  const [r] = await db.select().from(customRequests).where(eq(customRequests.id, id));
  if (!r || (r.customerId !== user.id && user.role !== "admin")) throw new HttpError(404, "Request not found.");
  return r;
}

async function changeStatus(r: { id: string; status: RequestStatus; customerId: string; title: string }, to: RequestStatus, actorId: string, note?: string, extra: Partial<typeof customRequests.$inferInsert> = {}) {
  await db.transaction(async (tx) => {
    await tx.update(customRequests).set({ status: to, updatedAt: new Date(), ...extra }).where(eq(customRequests.id, r.id));
    await tx.insert(customRequestEvents).values({ requestId: r.id, actorId, fromStatus: r.status, toStatus: to, note: note ?? null });
  });
}

export async function requestRoutes(app: FastifyInstance) {
  app.post("/requests", { preHandler: requireUser, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = createSchema.parse(req.body);
    const [r] = await db.insert(customRequests).values({
      customerId: req.user!.id, title: body.title, description: body.description, intendedUse: body.intendedUse || null,
      dimensionsNote: body.dimensionsNote || null, materialNote: body.materialNote || null, quantity: body.quantity,
      deadline: body.deadline || null, deliveryAddress: body.deliveryAddress || null, phone: body.phone || null,
    }).returning();
    await db.insert(customRequestEvents).values({ requestId: r!.id, actorId: req.user!.id, fromStatus: null, toStatus: "new", note: "Request submitted" });
    await notifyAdmins({ title: `New request: ${r!.title}`, body: `From @${req.user!.username}`, link: `/admin/requests/${r!.id}` });
    return reply.code(201).send({ request: r });
  });

  app.post("/requests/:id/files", { preHandler: requireUser, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const r = await getRequestFor((req.params as { id: string }).id, req.user!);
    if (r.customerId !== req.user!.id) throw new HttpError(403, "Only the customer can add files.");
    const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(customRequestFiles).where(eq(customRequestFiles.requestId, r.id));
    if (n >= MAX_FILES) throw new HttpError(400, `You can attach up to ${MAX_FILES} files.`, "file");
    let filename: string;
    let buf: Buffer;
    const ok = (name: string) => {
      if (!(ATTACHMENT_EXTS as readonly string[]).includes(extOf(name))) throw new HttpError(400, `Unsupported file type. Use ${ATTACHMENT_EXTS.join(", ")}.`, "file");
    };
    if (req.isMultipart()) {
      const part = await req.file({ limits: { fileSize: LIMITS.request() } });
      if (!part) throw new HttpError(400, "Choose a file to attach.", "file");
      filename = part.filename;
      ok(filename);
      buf = await part.toBuffer();
    } else {
      const b = z.object({ uploadKey: z.string().min(10).max(300), filename: z.string().min(1).max(200) }).parse(req.body);
      filename = b.filename;
      ok(filename);
      buf = await takeUpload(req.user!.id, b.uploadKey, LIMITS.request());
    }
    const ext = extOf(filename);
    validateContent(ext, buf);
    const fileId = randomUUID();
    const key = `requests/${r.id}/${fileId}.${ext}`;
    await storage.put(key, buf, mimeFor(ext));
    try {
      const [f] = await db.insert(customRequestFiles).values({
        id: fileId, requestId: r.id, storageKey: key, filename: filename.slice(0, 200), mime: mimeFor(ext), sizeBytes: buf.length,
      }).returning({ id: customRequestFiles.id, filename: customRequestFiles.filename, sizeBytes: customRequestFiles.sizeBytes, mime: customRequestFiles.mime });
      return reply.code(201).send({ file: f });
    } catch (err) {
      await storage.remove(key).catch(() => {});
      throw err;
    }
  });

  app.get("/requests/mine", { preHandler: requireUser }, async (req) => {
    const rows = await db.select().from(customRequests).where(eq(customRequests.customerId, req.user!.id)).orderBy(desc(customRequests.createdAt));
    return { requests: rows };
  });

  app.get("/requests/:id", { preHandler: requireUser }, async (req) => {
    const r = await getRequestFor((req.params as { id: string }).id, req.user!);
    const files = await db.select({ id: customRequestFiles.id, filename: customRequestFiles.filename, mime: customRequestFiles.mime, sizeBytes: customRequestFiles.sizeBytes })
      .from(customRequestFiles).where(eq(customRequestFiles.requestId, r.id));
    const events = await db.select({
      id: customRequestEvents.id, fromStatus: customRequestEvents.fromStatus, toStatus: customRequestEvents.toStatus,
      note: customRequestEvents.note, createdAt: customRequestEvents.createdAt, actor: users.username,
    }).from(customRequestEvents).leftJoin(users, eq(users.id, customRequestEvents.actorId))
      .where(eq(customRequestEvents.requestId, r.id)).orderBy(asc(customRequestEvents.createdAt));
    const [customer] = await db.select({ username: users.username, email: users.email }).from(users).where(eq(users.id, r.customerId));
    return { request: r, files, events, customer: req.user!.role === "admin" ? customer : { username: customer?.username }, labels: REQUEST_LABELS };
  });

  app.get("/requests/:id/files/:fileId", { preHandler: requireUser }, async (req, reply) => {
    const { id, fileId } = req.params as { id: string; fileId: string };
    const r = await getRequestFor(id, req.user!);
    const [f] = await db.select().from(customRequestFiles).where(and(eq(customRequestFiles.id, mustUuid(fileId, "File")), eq(customRequestFiles.requestId, r.id)));
    if (!f) throw new HttpError(404, "File not found.");
    return sendStored(reply, f.storageKey, { mime: f.mime, filename: f.filename });
  });

  app.post("/requests/:id/approve", { preHandler: requireUser }, async (req) => {
    const r = await getRequestFor((req.params as { id: string }).id, req.user!);
    if (r.customerId !== req.user!.id) throw new HttpError(403, "Only the customer can approve.");
    if (!["quotation_sent", "awaiting_approval"].includes(r.status)) throw new HttpError(400, "There is no quotation waiting for your approval.");
    await changeStatus(r, "approved", req.user!.id, "Customer approved the quotation");
    await notifyAdmins({ title: `Request approved: ${r.title}`, link: `/admin/requests/${r.id}` });
    return { ok: true };
  });

  app.post("/requests/:id/cancel", { preHandler: requireUser }, async (req) => {
    const r = await getRequestFor((req.params as { id: string }).id, req.user!);
    if (r.customerId !== req.user!.id) throw new HttpError(403, "Only the customer can cancel.");
    if (!["new", "under_review", "design_in_progress", "preview_sent", "quotation_sent", "awaiting_approval"].includes(r.status)) {
      throw new HttpError(400, "This request can no longer be cancelled here. Contact us.");
    }
    await changeStatus(r, "cancelled", req.user!.id, "Customer cancelled");
    await notifyAdmins({ title: `Request cancelled: ${r.title}`, link: `/admin/requests/${r.id}` });
    return { ok: true };
  });

  // ---- admin ----
  app.get("/admin/requests", { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ status: z.enum(REQUEST_STATUSES).optional() }).parse(req.query);
    const rows = await db.select({
      id: customRequests.id, title: customRequests.title, status: customRequests.status, quantity: customRequests.quantity,
      deadline: customRequests.deadline, createdAt: customRequests.createdAt, quotedAmountPkr: customRequests.quotedAmountPkr,
      customer: users.username,
    }).from(customRequests).innerJoin(users, eq(users.id, customRequests.customerId))
      .where(q.status ? eq(customRequests.status, q.status) : undefined).orderBy(desc(customRequests.createdAt)).limit(200);
    return { requests: rows, labels: REQUEST_LABELS };
  });

  app.post("/admin/requests/:id/status", { preHandler: requireAdmin }, async (req) => {
    const r = await getRequestFor((req.params as { id: string }).id, req.user!);
    const body = z.object({
      status: z.enum(REQUEST_STATUSES), note: z.string().trim().max(1000).optional(),
      quotedAmountPkr: z.number().int().min(1).max(10_000_000).optional(), quoteNote: z.string().trim().max(1000).optional(), skipPaymentCheck: z.boolean().optional(),
    }).parse(req.body);
    if (body.status === "quotation_sent" && body.quotedAmountPkr === undefined && r.quotedAmountPkr === null) {
      throw new HttpError(400, "Enter the quoted amount before sending a quotation.", "quotedAmountPkr");
    }
    if (body.status === "manufacturing" && r.status !== "manufacturing") {
      if (body.skipPaymentCheck) await audit(req.user!.id, "request.skip_payment_check", "request", r.id);
      else if (!(await hasPaymentCover({ requestId: r.id }))) throw new HttpError(400, "No confirmed payment yet. Confirm the customer's payment first, or skip the check for this request.");
    }
    const extra: Partial<typeof customRequests.$inferInsert> = {};
    if (body.quotedAmountPkr !== undefined) extra.quotedAmountPkr = body.quotedAmountPkr;
    if (body.quoteNote !== undefined) extra.quoteNote = body.quoteNote;
    await changeStatus(r, body.status, req.user!.id, body.note, extra);
    await audit(req.user!.id, "request.status", "request", r.id, { from: r.status, to: body.status });
    const amount = body.quotedAmountPkr ?? r.quotedAmountPkr;
    await notifyUser(r.customerId, {
      title: `${r.title}: ${REQUEST_LABELS[body.status]}`,
      body: body.status === "quotation_sent" && amount ? `Quotation: PKR ${amount.toLocaleString("en-PK")}. Review and approve it in your studio.` : body.note,
      link: `/requests/${r.id}`,
    });
    return { ok: true };
  });
}
