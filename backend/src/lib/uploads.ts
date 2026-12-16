import type { FastifyReply } from "fastify";
import { env } from "../config/env.js";
import { HttpError } from "./http.js";
import { storage } from "./storage.js";

export const LIMITS = {
  model: () => env.MAX_UPLOAD_MB * 1024 * 1024,
  request: () => 25 * 1024 * 1024,
  editor: () => 80 * 1024 * 1024,
} as const;

export const tmpPrefix = (userId: string) => `tmp/${userId}/`;

/**
 * Reads a file the browser uploaded straight to the bucket, then deletes the temporary copy.
 * The key must belong to this user, so nobody can claim someone else's upload.
 */
export async function takeUpload(userId: string, key: string, maxBytes: number): Promise<Buffer> {
  if (!key.startsWith(tmpPrefix(userId)) || key.includes("..")) throw new HttpError(400, "Upload not found. Try again.", "file");
  const size = await storage.size(key);
  if (size === null) throw new HttpError(400, "The upload did not finish. Try again.", "file");
  if (size > maxBytes) {
    await storage.remove(key).catch(() => {});
    throw new HttpError(413, "This file is too large.", "file");
  }
  const buf = await storage.read(key);
  await storage.remove(key).catch(() => {});
  return buf;
}

/** Sends a stored file: a short-lived signed link when the bucket supports it, otherwise streams it. */
export async function sendStored(reply: FastifyReply, key: string, o: { mime: string; filename?: string; inline?: boolean; cache?: string }) {
  reply.header("cache-control", o.cache ?? "private, no-store");
  if (storage.signedGetUrl) return reply.redirect(await storage.signedGetUrl(key, { contentType: o.mime, filename: o.inline ? undefined : o.filename }));
  reply.type(o.mime);
  if (o.filename && !o.inline) reply.header("content-disposition", `attachment; filename="${o.filename.replace(/[^\w.\-]/g, "_")}"`);
  return reply.send(await storage.get(key));
}
