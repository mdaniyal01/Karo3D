import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config/env.js";
import { db } from "../db/client.js";
import { modelFiles } from "../db/schema.js";
import { ATTACHMENT_EXTS } from "../lib/files.js";
import { requireUser } from "../lib/guards.js";
import { HttpError } from "../lib/http.js";
import { mimeFor } from "../lib/files.js";
import { requireViewableModel, mustUuid } from "../lib/model-queries.js";
import { storage } from "../lib/storage.js";
import { LIMITS, tmpPrefix } from "../lib/uploads.js";

export async function uploadRoutes(app: FastifyInstance) {
  /** Tells the website whether big files go straight to the bucket. */
  app.get("/config", { config: { rateLimit: false } }, async () => ({ directUpload: typeof storage.signedPutUrl === "function", maxUploadMb: env.MAX_UPLOAD_MB }));

  app.post("/uploads/url", { preHandler: requireUser, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req) => {
    if (!storage.signedPutUrl) throw new HttpError(400, "Direct upload is not enabled on this server.");
    const body = z.object({
      purpose: z.enum(["model", "request", "editor"]),
      size: z.number().int().min(1),
      ext: z.string().toLowerCase().refine((e) => (e === "json" ? true : (ATTACHMENT_EXTS as readonly string[]).includes(e)), "Unsupported file type."),
      contentType: z.string().max(100).default("application/octet-stream"),
    }).parse(req.body);
    if (body.size > LIMITS[body.purpose]()) throw new HttpError(413, "This file is too large.", "file");
    if (body.purpose === "editor" && body.ext !== "json") throw new HttpError(400, "Unsupported file type.", "file");
    const key = `${tmpPrefix(req.user!.id)}${randomUUID()}.${body.ext}`;
    return { key, url: await storage.signedPutUrl(key, body.contentType, body.size), headers: { "Content-Type": body.contentType } };
  });

  /** Signed link to the web preview, for browsers to fetch without cookies. url is null when files are streamed by the API. */
  app.get("/models/:id/preview-url", async (req) => {
    const m = await requireViewableModel(mustUuid((req.params as { id: string }).id, "Model"), req.user);
    const [file] = await db.select().from(modelFiles).where(and(eq(modelFiles.modelId, m.id), eq(modelFiles.kind, "preview_glb")));
    if (!file) throw new HttpError(404, "No web preview is available for this model.");
    if (!storage.signedGetUrl) return { url: null };
    return { url: await storage.signedGetUrl(file.storageKey, { contentType: mimeFor(file.format) }) };
  });
}
