import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { notifications, users } from "../db/schema.js";

type Note = { title: string; body?: string; link?: string };

export async function notifyUser(userId: string, n: Note) {
  await db.insert(notifications).values({ userId, title: n.title, body: n.body ?? null, link: n.link ?? null });
}

export async function notifyAdmins(n: Note) {
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  if (admins.length) {
    await db.insert(notifications).values(admins.map((a) => ({ userId: a.id, title: n.title, body: n.body ?? null, link: n.link ?? null })));
  }
}
