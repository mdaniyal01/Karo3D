import { randomUUID, createHash } from "node:crypto";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config/env.js";
import { db } from "../db/client.js";
import { modelBookmarks, modelFiles, modelLikes, models, users, type ModelStats } from "../db/schema.js";
import { MODEL_EXTS, extOf, mimeFor, validateContent } from "../lib/files.js";
import { requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import {
  analyzeGlb, analyzeGltfJson, analyzeTriangles, noAnalysis, parseObj, parseStl, trianglesToGlb, type Analysis,
} from "../lib/mesh.js";
import { cardSelect, findModelCard, isOwnerOrAdmin, mustUuid, requireViewableModel } from "../lib/model-queries.js";
import { storage } from "../lib/storage.js";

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
    const part = await req.file({ limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 } });
    if (!part) throw new HttpError(400, "Choose a file to upload.", "file");
    const meta = metaSchema.parse(fieldValues(part.fields));
    const ext = extOf(part.filename);
    if (!(MODEL_EXTS as readonly string[]).includes(ext)) {
      throw new HttpError(400, `Unsupported file type. Use ${MODEL_EXTS.join(", ").toUpperCase()}.`, "file");
    }
    const buf = await part.toBuffer();
    validateContent(ext, buf);

    let analysis: Analysis;
    let preview: { buf: Buffer; format: "glb" | "gltf" } | null = null;
    try {
      if (ext === "stl" || ext === "obj") {
        const pos = ext === "stl" ? parseStl(buf) : parseObj(buf);
        analysis = analyzeTriangles(pos);
        preview = { buf: trianglesToGlb(pos), format: "glb" };
      } else if (ext === "glb") {
        analysis = analyzeGlb(buf);
        preview = { buf, format: "glb" };
      } else if (ext === "gltf") {
        analysis = analyzeGltfJson(JSON.parse(buf.toString("utf8")));
        preview = { buf, format: "gltf" };
      } else {
        analysis = noAnalysis();
      }
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(400, "This file could not be read. It may be damaged.", "file");
    }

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
      ownerDisplayName: users.displayName,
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
    return {
      model: { ...m, ...detail },
      files: files.filter((f) => owner || f.kind !== "original").map((f) => ({ ...f })),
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
    if (body.tags) set.tags = parseTags(body.tags.join(","));
    if (body.visibility === "public" && !existing.publishedAt) set.publishedAt = new Date();
    await db.update(models).set(set).where(eq(models.id, id));
    return { model: await findModelCard(id) };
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
    return reply.type(mimeFor(file.format)).header("cache-control", "private, max-age=300").send(storage.get(file.storageKey));
  });

  /** Original file. Owner, admin, or anyone if the creator allows free download on a viewable model. */
  app.get("/models/:id/download", async (req, reply) => {
    const { id } = req.params as { id: string };
    const m = await requireViewableModel(mustUuid(id, "Model"), req.user);
    if (!isOwnerOrAdmin(m, req.user) && m.allowDownload !== "free") {
      throw new HttpError(403, "The creator has not allowed downloading this model.");
    }
    const [file] = await db.select().from(modelFiles).where(and(eq(modelFiles.modelId, m.id), eq(modelFiles.kind, "original")));
    if (!file) throw new HttpError(404, "File not found.");
    return reply.type(mimeFor(file.format)).header("content-disposition", `attachment; filename="${m.slug}.${file.format}"`)
      .header("cache-control", "private, no-store").send(storage.get(file.storageKey));
  });
}
