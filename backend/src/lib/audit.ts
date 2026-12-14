import { db } from "../db/client.js";
import { adminActions } from "../db/schema.js";

export async function audit(adminId: string, action: string, targetType: string, targetId: string, meta?: unknown) {
  await db.insert(adminActions).values({ adminId, action, targetType, targetId, meta: meta ?? null });
}
