import { randomUUID, createHash } from "node:crypto";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "../db/client.js";
import { modelBookmarks, modelFiles, modelLikes, models, users, type ModelStats } from "../db/schema.js";
import { MODEL_EXTS, extOf, mimeFor, validateContent } from "../lib/files.js";
import { requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { processModelFile } from "../lib/process-model.js";
import { canView, cardSelect, findModelCard, isOwnerOrAdmin, mustUuid, requirePublicModel, requireViewableModel } from "../lib/model-queries.js";
import { notifyUser } from "../lib/notify.js";
import { storage } from "../lib/storage.js";
import { LIMITS, sendStored, takeUpload } from "../lib/uploads.js";

const slugify = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "model";

const metaSchema = z.object({
  title: z.string().trim().min(2, "Give your model a title.").max(120),
  description: z.string().trim().max(5000).optional().default(""),
  category: z.string().trim().max(40).optional().default(""),
  tags: z.string().optional().default(""),
});

const parseTags = (raw: string) =>
  [...new Set(raw.split(",").map((t) => t.trim().toLowerCase().replace(/^#/, "")).filter((t) => /^[a-z0-9-]{1,24}$/.test(t)))].slice(0, 10);

const patchSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().max(40).optional(),
  tags: z.array(z.string()).max(10).optional(),
  visibility: z.enum(["private", "unlisted", "public"]).optional(),
  allowDownload: z.enum(["none", "free"]).optional(),
  allowPrinting: z.enum(["none", "owner_only", "anyone"]).optional(),
  licence: z.string().trim().max(60).optional(),
  allowRemix: z.boolean().optional(),
});

function fieldValues(fields: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    const val = (v as { value?: unknown } | undefined)?.value;
    if (typeof val === "string") out[k] = val;
  }
  return out;
}

export async function modelRoutes(app: FastifyInstance) {
  app.post("/models", { preHandler: requireUser, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req, reply) => {
    let filename: string;
    let meta: z.infer<typeof metaSchema>;
    let buf: Buffer;
    const allowed = (name: string) => {
      if (!(MODEL_EXTS as readonly string[]).includes(extOf(name))) {
        throw new HttpError(400, `Unsupported file type. Use ${MODEL_EXTS.join(", ").toUpperCase()}.`, "file");
      }
    };
    if (req.isMultipart()) {
      const part = await req.file({ limits: { fileSize: LIMITS.model() } });
      if (!part) throw new HttpError(400, "Choose a file to upload.", "file");
      meta = metaSchema.parse(fieldValues(part.fields));
      filename = part.filename;
      allowed(filename);
      buf = await part.toBuffer();
    } else {
      const b = metaSchema.extend({ uploadKey: z.string().min(10).max(300), filename: z.string().min(1).max(200) }).parse(req.body);
      meta = b; filename = b.filename;
      allowed(filename);
      buf = await takeUpload(req.user!.id, b.uploadKey, LIMITS.model());
    }
    const ext = extOf(filename);
    validateContent(ext, buf);

    const { analysis, preview } = processModelFile(ext, buf);

    const id = randomUUID();
    const originalKey = `models/${id}/original.${ext}`;
    const previewKey = preview ? `models/${id}/preview.${preview.format}` : null;
    const stats: ModelStats = {
      unit: analysis.unit, triangles: analysis.triangles, closedMesh: analysis.closedMesh,
      openEdges: analysis.openEdges, warnings: analysis.warnings,
    };
    try {
      await storage.put(originalKey, buf);
      if (preview && previewKey) await storage.put(previewKey, preview.buf);
      await db.transaction(async (tx) => {
        await tx.insert(models).values({
          id, ownerId: req.user!.id, slug: `${slugify(meta.title)}-${id.slice(0, 6)}`, title: meta.title,
          description: meta.description || null, category: meta.category || null, tags: parseTags(meta.tags),
          source: "upload", status: "ready", dimensionsMm: analysis.dimensionsMm, stats,
        });
        await tx.insert(modelFiles).values({
          modelId: id, kind: "original", format: ext, storageKey: originalKey, sizeBytes: buf.length,
          sha256: createHash("sha256").update(buf).digest("hex"),
        });
        if (preview && previewKey) {
          await tx.insert(modelFiles).values({ modelId: id, kind: "preview_glb", format: preview.format, storageKey: previewKey, sizeBytes: preview.buf.length });
        }
      });
    } catch (err) {
      await storage.remove(originalKey).catch(() => {});
      if (previewKey) await storage.remove(previewKey).catch(() => {});
      throw err;
    }
    const card = await findModelCard(id);
    return reply.code(201).send({ model: card });
  });

  app.get("/models/mine", { preHandler: requireUser }, async (req) => {
    const rows = await db.select(cardSelect).from(models).innerJoin(users, eq(users.id, models.ownerId))
      .where(eq(models.ownerId, req.user!.id)).orderBy(desc(models.createdAt));
    return { models: rows };
  });

  app.get("/models/saved", { preHandler: requireUser }, async (req) => {
    const rows = await db.select(cardSelect).from(modelBookmarks)
      .innerJoin(models, eq(models.id, modelBookmarks.modelId)).innerJoin(users, eq(users.id, models.ownerId))
      .where(and(eq(modelBookmarks.userId, req.user!.id), eq(models.visibility, "public"), eq(models.hiddenByAdmin, false)))
      .orderBy(desc(modelBookmarks.createdAt));
    return { models: rows };
  });

  app.get("/explore", async (req) => {
    const q = z.object({
      q: z.string().trim().max(80).optional(),
      category: z.string().trim().max(40).optional(),
      sort: z.enum(["new", "popular"]).default("new"),
      page: z.coerce.number().int().min(1).max(500).default(1),
      printable: z.enum(["1"]).optional(),
    }).parse(req.query);
    const limit = 24;
    const conds = [eq(models.visibility, "public"), eq(models.hiddenByAdmin, false), eq(models.status, "ready")];
    if (q.category) conds.push(eq(models.category, q.category));
    if (q.printable) conds.push(eq(models.allowPrinting, "anyone"));
    if (q.q) {
      const like = `%${q.q.replace(/[%_]/g, "")}%`;
      conds.push(or(ilike(models.title, like), ilike(models.description, like), sql`${q.q.toLowerCase().replace(/^#/, "")} = any(${models.tags})`)!);
    }
    const order = q.sort === "popular" ? [desc(cardSelect.likes), desc(models.publishedAt)] : [desc(models.publishedAt)];
    const rows = await db.select(cardSelect).from(models).innerJoin(users, eq(users.id, models.ownerId))
      .where(and(...conds)).orderBy(...order).limit(limit + 1).offset((q.page - 1) * limit);
    return { models: rows.slice(0, limit), hasMore: rows.length > limit };
  });

  app.get("/models/:ref", async (req) => {
    const { ref } = req.params as { ref: string };
    const m = await requireViewableModel(ref, req.user);
    const [detail] = await db.select({
      description: models.description, licence: models.licence, stats: models.stats, source: models.source,
      ownerDisplayName: users.displayName, remixOfId: models.remixOfId,
    }).from(models).innerJoin(users, eq(users.id, models.ownerId)).where(eq(models.id, m.id)).limit(1);
    const files = await db.select({ kind: modelFiles.kind, format: modelFiles.format, sizeBytes: modelFiles.sizeBytes })
      .from(modelFiles).where(eq(modelFiles.modelId, m.id));
    let liked = false, bookmarked = false;
    if (req.user) {
      const [l] = await db.select({ n: sql<number>`1` }).from(modelLikes).where(and(eq(modelLikes.modelId, m.id), eq(modelLikes.userId, req.user.id)));
      const [b] = await db.select({ n: sql<number>`1` }).from(modelBookmarks).where(and(eq(modelBookmarks.modelId, m.id), eq(modelBookmarks.userId, req.user.id)));
      liked = !!l; bookmarked = !!b;
    }
    const owner = isOwnerOrAdmin(m, req.user);
    let remixOf: { slug: string; title: string; ownerUsername: string } | null = null;
    if (detail?.remixOfId) {
      const origin = await findModelCard(detail.remixOfId);
      if (origin && canView(origin, req.user)) remixOf = { slug: origin.slug, title: origin.title, ownerUsername: origin.ownerUsername };
    }
    return {
      remixOf,
      model: { ...m, ...detail },
      files: files.filter((f) => owner || f.kind === "preview_glb").map((f) => ({ ...f })),
      viewer: { liked, bookmarked, isOwner: req.user?.username === m.ownerUsername, isAdmin: req.user?.role === "admin" },
    };
  });

  app.patch("/models/:id", { preHandler: requireUser }, async (req) => {
    const { id } = req.params as { id: string };
    mustUuid(id, "Model");
    const body = patchSchema.parse(req.body);
    const [existing] = await db.select({ ownerId: models.ownerId, publishedAt: models.publishedAt }).from(models).where(eq(models.id, id));
    if (!existing || existing.ownerId !== req.user!.id) throw new HttpError(404, "Model not found.");
    const set: Partial<typeof models.$inferInsert> = { updatedAt: new Date() };
    for (const k of ["title", "description", "category", "visibility", "allowDownload", "allowPrinting", "licence"] as const) {
      if (body[k] !== undefined) (set as Record<string, unknown>)[k] = body[k] === "" ? null : body[k];
    }
    if (body.allowRemix !== undefined) set.allowRemix = body.allowRemix;
    if (body.tags) set.tags = parseTags(body.tags.join(","));
    if (body.visibility === "public" && !existing.publishedAt) set.publishedAt = new Date();
    await db.update(models).set(set).where(eq(models.id, id));
    return { model: await findModelCard(id) };
  });

  /** Makes a private copy for the current user, crediting the original. Only when the creator allows remixing. */
  app.post("/models/:id/remix", { preHandler: requireUser, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const m = await requirePublicModel(mustUuid((req.params as { id: string }).id, "Model"));
    if (!m.allowRemix) throw new HttpError(403, "The creator has not allowed remixing this model.");
    const [src] = await db.select().from(models).where(eq(models.id, m.id));
    const files = await db.select().from(modelFiles).where(eq(modelFiles.modelId, m.id));
    if (!src) throw new HttpError(404, "Model not found.");
    const id = randomUUID();
    const out: { kind: "original" | "project" | "export_stl" | "preview_glb"; format: string; key: string; buf: Buffer }[] = [];
    let processed: ReturnType<typeof processModelFile>;
    if (src.source === "upload") {
      const orig = files.find((f) => f.kind === "original");
      if (!orig) throw new HttpError(404, "The source file is not available.");
      const buf = await storage.read(orig.storageKey);
      processed = processModelFile(orig.format, buf);
      out.push({ kind: "original", format: orig.format, key: `models/${id}/original.${orig.format}`, buf });
    } else {
      const proj = files.find((f) => f.kind === "project"), stl = files.find((f) => f.kind === "export_stl");
      if (!proj || !stl) throw new HttpError(404, "The source design is not available.");
      const stlBuf = await storage.read(stl.storageKey);
      processed = processModelFile("stl", stlBuf);
      out.push({ kind: "project", format: "json", key: `models/${id}/project.json`, buf: await storage.read(proj.storageKey) });
      out.push({ kind: "export_stl", format: "stl", key: `models/${id}/export.stl`, buf: stlBuf });
    }
    if (processed.preview) out.push({ kind: "preview_glb", format: processed.preview.format, key: `models/${id}/preview.${processed.preview.format}`, buf: processed.preview.buf });
    const a = processed.analysis;
    const stats: ModelStats = { unit: a.unit, triangles: a.triangles, closedMesh: a.closedMesh, openEdges: a.openEdges, warnings: a.warnings };
    const title = `Remix of ${m.title}`.slice(0, 120);
    try {
      for (const f of out) await storage.put(f.key, f.buf);
      await db.transaction(async (tx) => {
        await tx.insert(models).values({
          id, ownerId: req.user!.id, slug: `${slugify(title)}-${id.slice(0, 6)}`, title, category: src.category, tags: src.tags, licence: src.licence,
          source: src.source, status: "ready", dimensionsMm: a.dimensionsMm, stats, remixOfId: src.id,
        });
        await tx.insert(modelFiles).values(out.map((f) => ({ modelId: id, kind: f.kind, format: f.format, storageKey: f.key, sizeBytes: f.buf.length })));
      });
    } catch (err) {
      await Promise.all(out.map((f) => storage.remove(f.key).catch(() => {})));
      throw err;
    }
    if (src.ownerId !== req.user!.id) {
      await notifyUser(src.ownerId, { title: `@${req.user!.username} remixed ${m.title}`, link: `/models/${m.slug}` });
    }
    return reply.code(201).send({ model: await findModelCard(id) });
  });

  app.delete("/models/:id", { preHandler: requireUser }, async (req) => {
    const { id } = req.params as { id: string };
    mustUuid(id, "Model");
    const [existing] = await db.select({ ownerId: models.ownerId }).from(models).where(eq(models.id, id));
    if (!existing || existing.ownerId !== req.user!.id) throw new HttpError(404, "Model not found.");
    const files = await db.select({ key: modelFiles.storageKey }).from(modelFiles).where(eq(modelFiles.modelId, id));
    await db.delete(models).where(eq(models.id, id));
    await Promise.all(files.map((f) => storage.remove(f.key).catch(() => {})));
    return { ok: true };
  });

  /** Web preview (GLB). Viewable by anyone who may view the model. */
  app.get("/models/:id/preview", async (req, reply) => {
    const { id } = req.params as { id: string };
    const m = await requireViewableModel(mustUuid(id, "Model"), req.user);
    const [file] = await db.select().from(modelFiles).where(and(eq(modelFiles.modelId, m.id), eq(modelFiles.kind, "preview_glb")));
    if (!file) throw new HttpError(404, "No web preview is available for this model.");
    return sendStored(reply, file.storageKey, { mime: mimeFor(file.format), inline: true, cache: "private, max-age=120" });
  });

  /** Original file. Owner, admin, or anyone if the creator allows free download on a viewable model. */
  app.get("/models/:id/download", async (req, reply) => {
    const { id } = req.params as { id: string };
    const m = await requireViewableModel(mustUuid(id, "Model"), req.user);
    if (!isOwnerOrAdmin(m, req.user) && m.allowDownload !== "free") {
      throw new HttpError(403, "The creator has not allowed downloading this model.");
    }
    const candidates = await db.select().from(modelFiles).where(and(eq(modelFiles.modelId, m.id), inArray(modelFiles.kind, ["original", "export_stl"])));
    const file = candidates.find((f) => f.kind === "original") ?? candidates[0];
    if (!file) throw new HttpError(404, "File not found.");
    return sendStored(reply, file.storageKey, { mime: mimeFor(file.format), filename: `${m.slug}.${file.format}` });
  });
}
