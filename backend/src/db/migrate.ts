import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db, sql } from "./client.js";

try {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Migrations applied.");
} catch (err) {
  console.error("Migration failed:", err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
