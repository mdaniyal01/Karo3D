import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

// Tests run against a throwaway database, never the real one.
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a disposable database to run tests.");
process.env.DATABASE_URL = url;
process.env.NODE_ENV = "test";

const { buildApp } = await import("../src/app.js");
const { sql } = await import("../src/db/client.js");
const { migrate } = await import("drizzle-orm/postgres-js/migrator");
const { db } = await import("../src/db/client.js");

const ORIGIN = "http://localhost:3000";
const json = { "content-type": "application/json", origin: ORIGIN };
type App = Awaited<ReturnType<typeof buildApp>>;
let app: App;

const cookieOf = (res: { cookies: { name: string; value: string }[] }) =>
  res.cookies.find((c) => c.name === "karo3d_session");

before(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await sql`truncate users cascade`;
  app = await buildApp();
});
after(async () => { await app.close(); await sql.end(); });

describe("auth", () => {
  const creds = { email: "Ali@Example.com", username: "Ali_3D", password: "correct horse battery" };

  it("signs up, normalises input, sets an httpOnly cookie", async () => {
    const res = await app.inject({ method: "POST", url: "/auth/signup", headers: json, payload: creds });
    assert.equal(res.statusCode, 201);
    assert.equal(res.json().user.email, "ali@example.com");
    assert.equal(res.json().user.username, "ali_3d");
    assert.equal("passwordHash" in res.json().user, false);
    const c = res.cookies.find((x) => x.name === "karo3d_session") as { httpOnly?: boolean } | undefined;
    assert.ok(c?.httpOnly);
  });

  it("stores a hash, not the password", async () => {
    const [row] = await sql`select password_hash from users limit 1`;
    assert.ok(String(row?.password_hash).startsWith("scrypt$"));
    assert.ok(!String(row?.password_hash).includes(creds.password));
  });

  it("rejects duplicate email and username with 409", async () => {
    const a = await app.inject({ method: "POST", url: "/auth/signup", headers: json, payload: { ...creds, username: "other_one" } });
    assert.equal(a.statusCode, 409); assert.equal(a.json().field, "email");
    const b = await app.inject({ method: "POST", url: "/auth/signup", headers: json, payload: { ...creds, email: "x@example.com" } });
    assert.equal(b.statusCode, 409); assert.equal(b.json().field, "username");
  });

  it("validates input", async () => {
    const res = await app.inject({ method: "POST", url: "/auth/signup", headers: json, payload: { email: "nope", username: "a", password: "short" } });
    assert.equal(res.statusCode, 400);
  });

  it("rejects a wrong password and unknown email with the same message", async () => {
    const a = await app.inject({ method: "POST", url: "/auth/login", headers: json, payload: { email: "ali@example.com", password: "wrong password" } });
    const b = await app.inject({ method: "POST", url: "/auth/login", headers: json, payload: { email: "ghost@example.com", password: "wrong password" } });
    assert.equal(a.statusCode, 401); assert.equal(b.statusCode, 401);
    assert.equal(a.json().message, b.json().message);
  });

  it("logs in, /auth/me works, logout invalidates the session", async () => {
    const login = await app.inject({ method: "POST", url: "/auth/login", headers: json, payload: { email: "ALI@example.com", password: creds.password } });
    assert.equal(login.statusCode, 200);
    const token = cookieOf(login)!.value;
    const me = await app.inject({ method: "GET", url: "/auth/me", cookies: { karo3d_session: token } });
    assert.equal(me.json().user.username, "ali_3d");
    await app.inject({ method: "POST", url: "/auth/logout", headers: json, cookies: { karo3d_session: token } });
    const after = await app.inject({ method: "GET", url: "/auth/me", cookies: { karo3d_session: token } });
    assert.equal(after.json().user, null);
  });

  it("/auth/me without a cookie returns user null", async () => {
    const res = await app.inject({ method: "GET", url: "/auth/me" });
    assert.deepEqual(res.json(), { user: null });
  });

  it("blocks suspended users", async () => {
    await sql`update users set status = 'suspended'`;
    const res = await app.inject({ method: "POST", url: "/auth/login", headers: json, payload: { email: "ali@example.com", password: creds.password } });
    assert.equal(res.statusCode, 403);
    await sql`update users set status = 'active'`;
  });

  it("rejects writes from a foreign origin", async () => {
    const res = await app.inject({ method: "POST", url: "/auth/login", headers: { ...json, origin: "https://evil.example" }, payload: { email: "ali@example.com", password: creds.password } });
    assert.equal(res.statusCode, 403);
  });
});
