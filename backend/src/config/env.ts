import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  STORAGE_DIR: z.string().default("./storage"),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().default(100),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  console.error(`Invalid environment configuration. Check backend/.env\n${problems}`);
  process.exit(1);
}

// The postgres driver does not support channel_binding, so drop it if Neon's string includes it.
const dbUrl = new URL(parsed.data.DATABASE_URL);
dbUrl.searchParams.delete("channel_binding");

export const env = { ...parsed.data, DATABASE_URL: dbUrl.toString() };
