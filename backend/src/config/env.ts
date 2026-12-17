import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_DIR: z.string().default("./storage"),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  DB_POOL_MAX: z.coerce.number().int().positive().default(process.env.VERCEL ? 1 : 10),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().default(100),
  /** One origin, or several separated by commas. */
  FRONTEND_ORIGIN: z.string().default("http://localhost:3000").refine(
    (v) => v.split(",").every((o) => { try { new URL(o.trim()); return true; } catch { return false; } }),
    "FRONTEND_ORIGIN must be one or more full URLs separated by commas",
  ),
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

if (parsed.data.STORAGE_DRIVER === "s3") {
  const d = parsed.data;
  if (!d.S3_ENDPOINT || !d.S3_BUCKET || !d.S3_ACCESS_KEY_ID || !d.S3_SECRET_ACCESS_KEY) {
    console.error("STORAGE_DRIVER=s3 needs S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.");
    process.exit(1);
  }
}

export const env = {
  ...parsed.data,
  DATABASE_URL: dbUrl.toString(),
  FRONTEND_ORIGINS: parsed.data.FRONTEND_ORIGIN.split(",").map((o) => new URL(o.trim()).origin),
};
