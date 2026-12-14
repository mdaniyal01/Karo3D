import { eq } from "drizzle-orm";
import { db, sql } from "../db/client.js";
import { users } from "../db/schema.js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- you@example.com");
  process.exit(1);
}
const rows = await db.update(users).set({ role: "admin" }).where(eq(users.email, email)).returning({ username: users.username });
console.log(rows.length ? `@${rows[0]!.username} is now an admin.` : "No account with that email. Sign up on the website first.");
await sql.end();
