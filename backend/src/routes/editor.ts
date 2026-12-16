import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { modelFiles, models, type ModelStats } from "../db/schema.js";
import { validateContent } from "../lib/files.js";
import { requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { findModelCard, isOwnerOrAdmin, mustUuid, requireViewableModel } from "../lib/model-queries.js";
import { processModelFile } from "../lib/process-model.js";
import { storage } from "../lib/storage.js";
import { LIMITS, takeUpload } from "../lib/uploads.js";

const n = z.number().finite();
const vec = z.tuple([n, n, n]);
const projectSchema = z.object({
  version: z.literal(1),
  objects: z.array(z.object({
    id: z.string().max(64), name: z.string().max(80),
    kind: z.enum(["cube", "sphere", "cylinder", "cone", "torus", "mesh"]),
    position: vec, rotation: vec, scale: vec,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    positions: z.string().max(60_000_000).optional(),
  })).max(200),
});

const saveSchema = z.object({
  title: z.string().trim().min(2, "Give your design a title.").max(120),
  project: projectSchema,
  stlBase64: z.string().min(8),
});

const BODY_LIMIT = 80 * 1024 * 1024;

/** The design arrives either inline, or as a JSON file the browser uploaded straight to the bucket. */
async function readSave(req: FastifyRequest) {
  const raw = req.body as { uploadKey?: unknown; title?: unknown } | undefined;
  if (raw && typeof raw.uploadKey === "string") {
    const buf = await takeUpload(req.user!.id, raw.uploadKey, LIMITS.editor());
    let inner: unknown;
    try { inner = JSON.parse(buf.toString("utf8")); } catch { throw new HttpError(400, "The uploaded design could not be read."); }
    return saveSchema.parse({ ...(inner as object), title: raw.title ?? (inner as { title?: unknown }).title });
  }
  return saveSchema.parse(req.body);
}

async function processSave(body: z.infer<typeof saveSchema>) {
  const stl = Buffer.from(body.stlBase64, "base64");
  if (body.project.objects.length === 0) throw new HttpError(400, "Add at least one shape before saving.");
  validateContent("stl", stl);
  const { analysis, preview } = processModelFile("stl", stl);
  const project = Buffer.from(JSON.stringify(body.project), "utf8");
  return { stl, project, analysis, preview };
}

export async function editorRoutes(app: FastifyInstance) {
  app.post("/models/editor", { preHandler: requireUser, bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const body = await readSave(req);
    const { stl, project, analysis, preview } = await processSave(body);
    const id = randomUUID();
    const keys = { project: `models/${id}/project.json`, stl: `models/${id}/export.stl`, preview: `models/${id}/preview.glb` };
    const stats: ModelStats = { unit: "mm", triangles: analysis.triangles, closedMesh: analysis.closedMesh, openEdges: analysis.openEdges, warnings: analysis.warnings };
    try {
      await storage.put(keys.project, project);
      await storage.put(keys.stl, stl);
      if (preview) await storage.put(keys.preview, preview.buf);
      await db.transaction(async (tx) => {
        await tx.insert(models).values({
          id, ownerId: req.user!.id, slug: `${body.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "design"}-${id.slice(0, 6)}`,
          title: body.title, source: "editor", status: "ready", dimensionsMm: analysis.dimensionsMm, stats,
        });
        await tx.insert(modelFiles).values([
          { modelId: id, kind: "project", format: "json", storageKey: keys.project, sizeBytes: project.length },
          { modelId: id, kind: "export_stl", format: "stl", storageKey: keys.stl, sizeBytes: stl.length, sha256: createHash("sha256").update(stl).digest("hex") },
          ...(preview ? [{ modelId: id, kind: "preview_glb" as const, format: "glb", storageKey: keys.preview, sizeBytes: preview.buf.length }] : []),
        ]);
      });
    } catch (err) {
      await Promise.all(Object.values(keys).map((k) => storage.remove(k).catch(() => {})));
      throw err;
    }
    return reply.code(201).send({ model: await findModelCard(id) });
  });

  /** Saving again replaces the project and its exported mesh. The model keeps its id, link and settings. */
  app.put("/models/:id/editor", { preHandler: requireUser, bodyLimit: BODY_LIMIT }, async (req) => {
    const id = mustUuid((req.params as { id: string }).id, "Model");
    const body = await readSave(req);
    const [m] = await db.select({ ownerId: models.ownerId, source: models.source }).from(models).where(eq(models.id, id));
    if (!m || m.ownerId !== req.user!.id) throw new HttpError(404, "Model not found.");
    if (m.source !== "editor") throw new HttpError(400, "Only designs made in the studio can be re-saved from the studio.");
    const { stl, project, analysis, preview } = await processSave(body);
    const keys = { project: `models/${id}/project.json`, stl: `models/${id}/export.stl`, preview: `models/${id}/preview.glb` };
    await storage.put(keys.project, project);
    await storage.put(keys.stl, stl);
    if (preview) await storage.put(keys.preview, preview.buf);
    const stats: ModelStats = { unit: "mm", triangles: analysis.triangles, closedMesh: analysis.closedMesh, openEdges: analysis.openEdges, warnings: analysis.warnings };
    await db.transaction(async (tx) => {
      await tx.delete(modelFiles).where(and(eq(modelFiles.modelId, id), inArray(modelFiles.kind, ["project", "export_stl", "preview_glb"])));
      await tx.insert(modelFiles).values([
        { modelId: id, kind: "project", format: "json", storageKey: keys.project, sizeBytes: project.length },
        { modelId: id, kind: "export_stl", format: "stl", storageKey: keys.stl, sizeBytes: stl.length, sha256: createHash("sha256").update(stl).digest("hex") },
        ...(preview ? [{ modelId: id, kind: "preview_glb" as const, format: "glb", storageKey: keys.preview, sizeBytes: preview.buf.length }] : []),
      ]);
      await tx.update(models).set({ title: body.title, dimensionsMm: analysis.dimensionsMm, stats, updatedAt: new Date() }).where(eq(models.id, id));
    });
    return { model: await findModelCard(id) };
  });

  app.get("/models/:id/project", { preHandler: requireUser }, async (req) => {
    const m = await requireViewableModel(mustUuid((req.params as { id: string }).id, "Model"), req.user);
    if (!isOwnerOrAdmin(m, req.user)) throw new HttpError(403, "Only the creator can open the editable project.");
    const [f] = await db.select().from(modelFiles).where(and(eq(modelFiles.modelId, m.id), eq(modelFiles.kind, "project")));
    if (!f) throw new HttpError(404, "This model has no editable project.");
    return { title: m.title, project: JSON.parse((await storage.read(f.storageKey)).toString("utf8")) };
  });
}
