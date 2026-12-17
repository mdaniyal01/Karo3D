import { createHash, randomBytes } from "node:crypto";
import { env } from "../config/env.js";
import { db } from "../db/client.js";
import { passwordResets } from "../db/schema.js";

export const hashResetToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** Creates a one-hour reset link for a user. */
export async function createResetLink(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(passwordResets).values({ id: hashResetToken(token), userId, expiresAt: new Date(Date.now() + 60 * 60 * 1000) });
  return `${env.FRONTEND_ORIGINS[0]}/reset-password?token=${token}`;
}
