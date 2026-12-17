import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { customRequestEvents, customRequests, printJobs, printOrderEvents, printOrders, printers } from "../db/schema.js";
import { audit } from "../lib/audit.js";
import { requireAdmin } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { mustUuid } from "../lib/model-queries.js";
import { notifyUser } from "../lib/notify.js";

const printerBody = z.object({
  name: z.string().trim().min(2).max(60),
  model: z.string().trim().max(80).optional(),
  buildVolume: z.string().trim().max(60).optional(),
  materials: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  colors: z.array(z.string().trim().min(1).max(30)).max(30).default([]),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(["active", "maintenance", "offline"]).default("active"),
});

const isUnique = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code === "23505" || (e as { cause?: { code?: string } })?.cause?.code === "23505";

/** When a print finishes, the linked order or request moves on to quality check. */
async function advanceAfterPrint(job: { orderId: string | null; requestId: string | null; title: string }, actorId: string) {
  if (job.orderId) {
    const [o] = await db.select().from(printOrders).where(eq(printOrders.id, job.orderId));
    if (o && o.status === "printing") {
      await db.transaction(async (tx) => {
        await tx.update(printOrders).set({ status: "quality_check", updatedAt: new Date() }).where(eq(printOrders.id, o.id));
        await tx.insert(printOrderEvents).values({ orderId: o.id, actorId, fromStatus: "printing", toStatus: "quality_check", note: "Print job completed" });
      });
      await notifyUser(o.customerId, { title: `${o.modelTitle}: Quality check`, body: "Printing is finished. We are checking quality.", link: `/orders/${o.id}` });
    }
  }
  if (job.requestId) {
    const [r] = await db.select().from(customRequests).where(eq(customRequests.id, job.requestId));
    if (r && r.status === "manufacturing") {
      await db.transaction(async (tx) => {
        await tx.update(customRequests).set({ status: "quality_check", updatedAt: new Date() }).where(eq(customRequests.id, r.id));
        await tx.insert(customRequestEvents).values({ requestId: r.id, actorId, fromStatus: "manufacturing", toStatus: "quality_check", note: "Print job completed" });
      });
      await notifyUser(r.customerId, { title: `${r.title}: Quality check`, body: "Printing is finished. We are checking quality.", link: `/requests/${r.id}` });
    }
  }
}

export async function manufacturingRoutes(app: FastifyInstance) {
  app.get("/admin/printers", { preHandler: requireAdmin }, async () => ({
    printers: await db.select({
      id: printers.id, name: printers.name, model: printers.model, status: printers.status, materials: printers.materials, colors: printers.colors,
      buildVolume: printers.buildVolume, notes: printers.notes,
      currentJob: sql<string | null>`(select title from print_jobs j where j.printer_id = ${printers.id} and j.status = 'printing' limit 1)`,
    }).from(printers).orderBy(asc(printers.name)),
  }));

  app.post("/admin/printers", { preHandler: requireAdmin }, async (req, reply) => {
    const b = printerBody.parse(req.body);
    try {
      const [p] = await db.insert(printers).values({ name: b.name, model: b.model || null, buildVolume: b.buildVolume || null, materials: b.materials, colors: b.colors, notes: b.notes || null, status: b.status }).returning();
      await audit(req.user!.id, "printer.create", "printer", p!.id);
      return reply.code(201).send({ printer: p });
    } catch (e) {
      if (isUnique(e)) throw new HttpError(409, "A printer with this name already exists.", "name");
      throw e;
    }
  });

  app.post("/admin/printers/:id", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Printer");
    const b = printerBody.partial().parse(req.body);
    const set: Partial<typeof printers.$inferInsert> = { updatedAt: new Date() };
    for (const k of ["name", "model", "buildVolume", "materials", "colors", "notes", "status"] as const) if (b[k] !== undefined) (set as Record<string, unknown>)[k] = b[k] === "" ? null : b[k];
    const res = await db.update(printers).set(set).where(eq(printers.id, id)).returning({ id: printers.id });
    if (!res.length) throw new HttpError(404, "Printer not found.");
    await audit(req.user!.id, "printer.update", "printer", id, b);
    return { ok: true };
  });

  app.get("/admin/jobs", { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ status: z.enum(["queued", "printing", "completed", "failed", "cancelled"]).optional() }).parse(req.query);
    const rows = await db.select({
      id: printJobs.id, title: printJobs.title, status: printJobs.status, printerId: printJobs.printerId, printer: printers.name,
      orderId: printJobs.orderId, requestId: printJobs.requestId, estimatedMinutes: printJobs.estimatedMinutes,
      estimatedGrams: printJobs.estimatedGrams, actualGrams: printJobs.actualGrams, failureReason: printJobs.failureReason, notes: printJobs.notes,
      startedAt: printJobs.startedAt, finishedAt: printJobs.finishedAt, createdAt: printJobs.createdAt,
    }).from(printJobs).leftJoin(printers, eq(printers.id, printJobs.printerId))
      .where(q.status ? eq(printJobs.status, q.status) : undefined).orderBy(desc(printJobs.createdAt)).limit(300);
    return {
      jobs: rows.map((j) => ({
        ...j,
        estimatedFinish: j.status === "printing" && j.startedAt && j.estimatedMinutes ? new Date(j.startedAt.getTime() + j.estimatedMinutes * 60_000) : null,
      })),
    };
  });

  app.post("/admin/jobs", { preHandler: requireAdmin }, async (req, reply) => {
    const b = z.object({
      title: z.string().trim().min(2).max(120).optional(), printerId: z.string().uuid().optional(),
      orderId: z.string().uuid().optional(), requestId: z.string().uuid().optional(),
      estimatedMinutes: z.number().int().min(1).max(60 * 24 * 14).optional(), estimatedGrams: z.number().int().min(1).max(100000).optional(),
      notes: z.string().trim().max(500).optional(),
    }).refine((v) => !(v.orderId && v.requestId), { message: "Link a job to an order or a request, not both." }).parse(req.body);
    let title = b.title;
    if (b.orderId) {
      const [o] = await db.select({ t: printOrders.modelTitle }).from(printOrders).where(eq(printOrders.id, b.orderId));
      if (!o) throw new HttpError(404, "Order not found.");
      title ??= o.t;
    }
    if (b.requestId) {
      const [r] = await db.select({ t: customRequests.title }).from(customRequests).where(eq(customRequests.id, b.requestId));
      if (!r) throw new HttpError(404, "Request not found.");
      title ??= r.t;
    }
    if (!title) throw new HttpError(400, "Give the job a title.", "title");
    const [j] = await db.insert(printJobs).values({
      title, printerId: b.printerId ?? null, orderId: b.orderId ?? null, requestId: b.requestId ?? null,
      estimatedMinutes: b.estimatedMinutes ?? null, estimatedGrams: b.estimatedGrams ?? null, notes: b.notes || null,
    }).returning();
    await audit(req.user!.id, "job.create", "job", j!.id);
    return reply.code(201).send({ job: j });
  });

  app.post("/admin/jobs/:id", { preHandler: requireAdmin }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Job");
    const b = z.object({
      action: z.enum(["start", "complete", "fail", "cancel", "requeue"]),
      printerId: z.string().uuid().optional(), actualGrams: z.number().int().min(0).max(100000).optional(),
      failureReason: z.string().trim().max(300).optional(),
    }).parse(req.body);
    const [j] = await db.select().from(printJobs).where(eq(printJobs.id, id));
    if (!j) throw new HttpError(404, "Job not found.");
    const bad = (m: string) => new HttpError(400, m);

    if (b.action === "start") {
      if (j.status !== "queued") throw bad("Only a queued job can be started.");
      const printerId = b.printerId ?? j.printerId;
      if (!printerId) throw bad("Choose a printer to start this job.");
      const [p] = await db.select().from(printers).where(eq(printers.id, printerId));
      if (!p) throw new HttpError(404, "Printer not found.");
      if (p.status !== "active") throw bad(`This printer is ${p.status}.`);
      const [busy] = await db.select({ n: sql<number>`count(*)::int` }).from(printJobs).where(and(eq(printJobs.printerId, printerId), eq(printJobs.status, "printing")));
      if ((busy?.n ?? 0) > 0) throw new HttpError(409, "That printer is already printing a job.");
      await db.update(printJobs).set({ status: "printing", printerId, startedAt: new Date(), updatedAt: new Date() }).where(eq(printJobs.id, id));
    } else if (b.action === "complete") {
      if (j.status !== "printing") throw bad("Only a printing job can be completed.");
      await db.update(printJobs).set({ status: "completed", finishedAt: new Date(), actualGrams: b.actualGrams ?? j.estimatedGrams, updatedAt: new Date() }).where(eq(printJobs.id, id));
      await advanceAfterPrint(j, req.user!.id);
    } else if (b.action === "fail") {
      if (j.status !== "printing") throw bad("Only a printing job can be marked failed.");
      if (!b.failureReason) throw new HttpError(400, "Say what went wrong.", "failureReason");
      await db.update(printJobs).set({ status: "failed", finishedAt: new Date(), failureReason: b.failureReason, actualGrams: b.actualGrams ?? null, updatedAt: new Date() }).where(eq(printJobs.id, id));
    } else if (b.action === "cancel") {
      if (!["queued", "printing"].includes(j.status)) throw bad("This job cannot be cancelled.");
      await db.update(printJobs).set({ status: "cancelled", finishedAt: new Date(), updatedAt: new Date() }).where(eq(printJobs.id, id));
    } else {
      if (!["failed", "cancelled"].includes(j.status)) throw bad("Only a failed or cancelled job can be queued again.");
      await db.update(printJobs).set({ status: "queued", startedAt: null, finishedAt: null, failureReason: null, updatedAt: new Date() }).where(eq(printJobs.id, id));
    }
    await audit(req.user!.id, `job.${b.action}`, "job", id);
    return { ok: true };
  });

  app.get("/admin/manufacturing/stats", { preHandler: requireAdmin }, async () => {
    const [s] = await db.select({
      printersActive: sql<number>`(select count(*)::int from printers where status = 'active')`,
      printersTotal: sql<number>`(select count(*)::int from printers)`,
      queued: sql<number>`(select count(*)::int from print_jobs where status = 'queued')`,
      printing: sql<number>`(select count(*)::int from print_jobs where status = 'printing')`,
      completed: sql<number>`(select count(*)::int from print_jobs where status = 'completed')`,
      failed: sql<number>`(select count(*)::int from print_jobs where status = 'failed')`,
      gramsUsed: sql<number>`(select coalesce(sum(actual_grams), 0)::int from print_jobs where status in ('completed','failed'))`,
    }).from(sql`(select 1) x`);
    const finished = (s!.completed + s!.failed) || 0;
    return { stats: { ...s, failureRatePercent: finished ? Math.round((s!.failed / finished) * 100) : null } };
  });
}
