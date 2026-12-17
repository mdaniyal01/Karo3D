import { and, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { models, users } from "../db/schema.js";
import { HttpError } from "./http.js";
import type { SessionUser } from "./guards.js";

export const cardSelect = {
  id: models.id, slug: models.slug, title: models.title, category: models.category, tags: models.tags,
  dimensionsMm: models.dimensionsMm, featured: models.featured, createdAt: models.createdAt, publishedAt: models.publishedAt,
  visibility: models.visibility, status: models.status, allowPrinting: models.allowPrinting, allowDownload: models.allowDownload,
  hiddenByAdmin: models.hiddenByAdmin, allowRemix: models.allowRemix,
  ownerUsername: users.username,
  likes: sql<number>`(select count(*)::int from model_likes l where l.model_id = ${models.id})`,
  comments: sql<number>`(select count(*)::int from comments c where c.model_id = ${models.id} and c.deleted_at is null)`,
  hasPreview: sql<boolean>`exists(select 1 from model_files f where f.model_id = ${models.id} and f.kind = 'preview_glb')`,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

export function mustUuid(s: string, what = "Item") {
  if (!isUuid(s)) throw new HttpError(404, `${what} not found.`);
  return s;
}

export async function findModelCard(ref: string) {
  const where = isUuid(ref) ? eq(models.id, ref) : eq(models.slug, ref);
  const [row] = await db.select(cardSelect).from(models).innerJoin(users, eq(users.id, models.ownerId)).where(where).limit(1);
  return row ?? null;
}

type Viewable = { visibility: "private" | "unlisted" | "public"; hiddenByAdmin: boolean; ownerUsername: string };

export function canView(m: Viewable, user: SessionUser | null) {
  const privileged = !!user && (user.role === "admin" || user.username === m.ownerUsername);
  if (privileged) return true;
  return m.visibility !== "private" && !m.hiddenByAdmin;
}

export const isOwnerOrAdmin = (m: { ownerUsername: string }, user: SessionUser | null) =>
  !!user && (user.role === "admin" || user.username === m.ownerUsername);

export async function requireViewableModel(ref: string, user: SessionUser | null) {
  const m = await findModelCard(ref);
  if (!m || !canView(m, user)) throw new HttpError(404, "Model not found.");
  return m;
}

export async function requirePublicModel(ref: string) {
  const m = await findModelCard(ref);
  if (!m || m.visibility !== "public" || m.hiddenByAdmin) throw new HttpError(404, "Model not found.");
  return m;
}

export const modelOwnerOnly = and;
