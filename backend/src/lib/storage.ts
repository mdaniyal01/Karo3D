import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env.js";
import { HttpError } from "./http.js";

/**
 * Private file storage. Files are only served through authorised API routes. With the s3 driver the API
 * hands out short-lived signed links after checking permissions, and browsers upload large files straight to the bucket.
 */
export interface Storage {
  put(key: string, data: Buffer, contentType?: string): Promise<void>;
  get(key: string): Promise<Readable>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  size(key: string): Promise<number | null>;
  signedGetUrl?(key: string, o: { contentType?: string; filename?: string }): Promise<string>;
  signedPutUrl?(key: string, contentType: string, size: number): Promise<string>;
}

const KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/;
const assertKey = (key: string) => {
  if (!KEY_RE.test(key) || key.includes("..")) throw new Error("Invalid storage key");
};

function localDriver(): Storage {
  const root = path.resolve(env.STORAGE_DIR);
  const resolve = (key: string) => {
    assertKey(key);
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
    return full;
  };
  return {
    async put(key, data) {
      const full = resolve(key);
      try {
        await mkdir(path.dirname(full), { recursive: true });
        await writeFile(full, data);
      } catch (err) {
        // Serverless hosts such as Vercel have no writable permanent disk.
        if (["EROFS", "EACCES", "EPERM", "ENOENT"].includes((err as NodeJS.ErrnoException).code ?? "")) {
          throw new HttpError(503, "File storage is not set up on this server yet, so files cannot be saved.");
        }
        throw err;
      }
    },
    async get(key) { return createReadStream(resolve(key)); },
    read: (key) => readFile(resolve(key)),
    async remove(key) { await rm(resolve(key), { force: true }); },
    async size(key) { try { return (await stat(resolve(key))).size; } catch { return null; } },
  };
}

function s3Driver(): Storage {
  const bucket = env.S3_BUCKET!;
  const client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
    // Signed upload links must not demand checksum headers that browsers do not send.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const bytes = async (key: string) => {
    const r = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    return r.Body as Readable;
  };
  return {
    async put(key, data, contentType) {
      assertKey(key);
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ContentType: contentType }));
    },
    async get(key) { assertKey(key); return bytes(key); },
    async read(key) {
      assertKey(key);
      const chunks: Buffer[] = [];
      for await (const c of await bytes(key)) chunks.push(c as Buffer);
      return Buffer.concat(chunks);
    },
    async remove(key) { assertKey(key); await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })); },
    async size(key) {
      assertKey(key);
      try { return (await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))).ContentLength ?? null; }
      catch { return null; }
    },
    signedGetUrl(key, o) {
      assertKey(key);
      return getSignedUrl(client, new GetObjectCommand({
        Bucket: bucket, Key: key, ResponseContentType: o.contentType,
        ResponseContentDisposition: o.filename ? `attachment; filename="${o.filename.replace(/[^\w.\-]/g, "_")}"` : undefined,
      }), { expiresIn: 300 });
    },
    signedPutUrl(key, contentType, size) {
      assertKey(key);
      return getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: size }), { expiresIn: 900 });
    },
  };
}

export const storage: Storage = env.STORAGE_DRIVER === "s3" ? s3Driver() : localDriver();
export const directUploadEnabled = typeof storage.signedPutUrl === "function";
