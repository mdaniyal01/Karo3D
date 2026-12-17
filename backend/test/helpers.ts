import { tmpdir } from "node:os";
import path from "node:path";

export const ORIGIN = "http://localhost:3000";

export async function boot(extraEnv: Record<string, string> = {}) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to a disposable database to run tests.");
  process.env.DATABASE_URL = url;
  process.env.NODE_ENV = "test";
  Object.assign(process.env, extraEnv);
  process.env.STORAGE_DIR = path.join(tmpdir(), `karo3d-test-${process.pid}`);
  const { buildApp } = await import("../src/app.js");
  const { sql, db } = await import("../src/db/client.js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  await migrate(db, { migrationsFolder: "./drizzle" });
  await sql`truncate users, materials, printers, settings cascade`;
  const app = await buildApp();
  return { app, sql };
}
type App = Awaited<ReturnType<typeof boot>>["app"];

export function multipart(fields: Record<string, string>, file?: { name: string; data: Buffer }) {
  const b = "----t" + Math.random().toString(16).slice(2);
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  if (file) {
    parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), file.data, Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { "content-type": `multipart/form-data; boundary=${b}`, origin: ORIGIN } };
}

export async function signup(app: App, name: string) {
  const res = await app.inject({
    method: "POST", url: "/auth/signup", headers: { "content-type": "application/json", origin: ORIGIN },
    payload: { email: `${name}@example.com`, username: name, password: "password123" },
  });
  if (res.statusCode !== 201) throw new Error(`signup failed: ${res.body}`);
  const token = res.cookies.find((c) => c.name === "karo3d_session")!.value;
  return { id: res.json().user.id as string, cookies: { karo3d_session: token } };
}

/** Binary STL of an axis-aligned cube with the given edge length in mm. */
export function cubeStl(size = 10): Buffer {
  const s = size;
  const v = [[0,0,0],[s,0,0],[s,s,0],[0,s,0],[0,0,s],[s,0,s],[s,s,s],[0,s,s]];
  const tris = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const o = 84 + i * 50 + 12;
    t.forEach((vi, j) => v[vi]!.forEach((c, k) => buf.writeFloatLE(c, o + (j * 3 + k) * 4)));
  });
  return buf;
}
