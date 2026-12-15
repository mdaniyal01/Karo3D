import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";

/**
 * Private file storage. Files are only ever served through authorised API routes, never by public URL.
 * This local-disk driver can be replaced by an S3/R2 driver with the same four functions.
 */
const root = path.resolve(env.STORAGE_DIR);

function resolveKey(key: string): string {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/.test(key) || key.includes("..")) throw new Error("Invalid storage key");
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export const storage = {
  async put(key: string, data: Buffer) {
    const full = resolveKey(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
  },
  get(key: string) {
    return createReadStream(resolveKey(key));
  },
  async read(key: string) {
    return readFile(resolveKey(key));
  },
  async remove(key: string) {
    await rm(resolveKey(key), { force: true });
  },
};
