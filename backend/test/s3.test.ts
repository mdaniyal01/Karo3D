import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import S3rver from "s3rver";
import { ORIGIN, boot, cubeStl, signup } from "./helpers.js";

// A fake S3 server stands in for Cloudflare R2, so this runs offline.
const PORT = 4599;
const json = { "content-type": "application/json", origin: ORIGIN };
let c: Awaited<ReturnType<typeof boot>>;
let s3: S3rver;
let me: Awaited<ReturnType<typeof signup>>, other: typeof me;
let modelId = "";

const call = (method: "GET" | "POST", url: string, who?: { cookies: Record<string, string> }, payload?: object) =>
  c.app.inject({ method, url, headers: json, cookies: who?.cookies, payload });

async function directUpload(who: typeof me, purpose: string, ext: string, data: Buffer, contentType = "application/octet-stream") {
  const r = await call("POST", "/uploads/url", who, { purpose, size: data.length, ext, contentType });
  assert.equal(r.statusCode, 200, r.body);
  const { key, url } = r.json();
  const put = await fetch(url, { method: "PUT", headers: { "Content-Type": contentType }, body: data });
  assert.equal(put.status, 200, await put.text());
  return key as string;
}

before(async () => {
  s3 = new S3rver({ port: PORT, address: "127.0.0.1", silent: true, directory: mkdtempSync(path.join(tmpdir(), "s3rver-")), configureBuckets: [{ name: "karo-test", configs: [] }] });
  await s3.run();
  c = await boot({
    STORAGE_DRIVER: "s3", S3_ENDPOINT: `http://127.0.0.1:${PORT}`, S3_BUCKET: "karo-test", S3_ACCESS_KEY_ID: "S3RVER", S3_SECRET_ACCESS_KEY: "S3RVER", S3_REGION: "us-east-1",
  });
  me = await signup(c.app, "r2user");
  other = await signup(c.app, "r2other");
});
after(async () => { await c.app.close(); await c.sql.end(); await s3.close(); });

describe("direct-to-bucket uploads", () => {
  it("reports that direct upload is on", async () => {
    assert.equal((await call("GET", "/config")).json().directUpload, true);
  });

  it("requires sign in and validates size and type", async () => {
    assert.equal((await call("POST", "/uploads/url", undefined, { purpose: "model", size: 10, ext: "stl" })).statusCode, 401);
    assert.equal((await call("POST", "/uploads/url", me, { purpose: "model", size: 10 ** 10, ext: "stl" })).statusCode, 413);
    assert.equal((await call("POST", "/uploads/url", me, { purpose: "model", size: 10, ext: "exe" })).statusCode, 400);
    assert.equal((await call("POST", "/uploads/url", me, { purpose: "request", size: 30 * 1024 * 1024, ext: "pdf" })).statusCode, 413);
  });

  it("creates a model from a file uploaded straight to the bucket", async () => {
    const key = await directUpload(me, "model", "stl", cubeStl(12));
    const res = await call("POST", "/models", me, { uploadKey: key, filename: "cube.stl", title: "Bucket cube" });
    assert.equal(res.statusCode, 201, res.body);
    modelId = res.json().model.id;
    assert.deepEqual(res.json().model.dimensionsMm, { x: 12, y: 12, z: 12 });
    // the temporary upload is gone and cannot be claimed twice
    assert.equal((await call("POST", "/models", me, { uploadKey: key, filename: "cube.stl", title: "Again" })).statusCode, 400);
  });

  it("will not let someone else claim your upload", async () => {
    const key = await directUpload(me, "model", "stl", cubeStl(5));
    assert.equal((await call("POST", "/models", other, { uploadKey: key, filename: "x.stl", title: "Stolen" })).statusCode, 400);
    assert.equal((await call("POST", "/models", me, { uploadKey: "tmp/../../etc/passwd", filename: "x.stl", title: "Bad" })).statusCode, 400);
  });

  it("rejects an uploaded file whose content does not match its type", async () => {
    const key = await directUpload(me, "model", "stl", Buffer.from("definitely not an stl"));
    assert.equal((await call("POST", "/models", me, { uploadKey: key, filename: "fake.stl", title: "Fake" })).statusCode, 400);
  });

  it("gives a signed preview link to viewers only, and the file is a real GLB", async () => {
    assert.equal((await call("GET", `/models/${modelId}/preview-url`, other)).statusCode, 404); // private
    const r = await call("GET", `/models/${modelId}/preview-url`, me);
    assert.equal(r.statusCode, 200);
    const file = await fetch(r.json().url);
    assert.equal(file.status, 200);
    assert.equal(Buffer.from(await file.arrayBuffer()).subarray(0, 4).toString(), "glTF");
  });

  it("download redirects to a signed link only when allowed", async () => {
    await c.app.inject({ method: "PATCH", url: `/models/${modelId}`, headers: json, cookies: me.cookies, payload: { visibility: "public" } });
    assert.equal((await call("GET", `/models/${modelId}/download`, other)).statusCode, 403);
    const own = await call("GET", `/models/${modelId}/download`, me);
    assert.equal(own.statusCode, 302);
    const file = await fetch(own.headers.location as string);
    assert.equal(file.status, 200);
    assert.equal((await file.arrayBuffer()).byteLength, cubeStl(12).length);
  });

  it("attaches a request file uploaded to the bucket", async () => {
    const reqRes = await call("POST", "/requests", me, { title: "Bracket", description: "Replacement bracket for a shelf" });
    const id = reqRes.json().request.id;
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const key = await directUpload(me, "request", "png", png, "image/png");
    const up = await call("POST", `/requests/${id}/files`, me, { uploadKey: key, filename: "bracket.png" });
    assert.equal(up.statusCode, 201, up.body);
    const dl = await call("GET", `/requests/${id}/files/${up.json().file.id}`, me);
    assert.equal(dl.statusCode, 302);
    assert.equal((await fetch(dl.headers.location as string)).status, 200);
    assert.equal((await call("GET", `/requests/${id}/files/${up.json().file.id}`, other)).statusCode, 404);
  });

  it("saves a studio design sent as an uploaded JSON file", async () => {
    const project = { version: 1, objects: [{ id: "a", name: "Cube", kind: "cube", position: [0, 5, 0], rotation: [0, 0, 0], scale: [10, 10, 10], color: "#cccccc" }] };
    const payload = Buffer.from(JSON.stringify({ project, stlBase64: cubeStl(10).toString("base64") }));
    const key = await directUpload(me, "editor", "json", payload, "application/json");
    const res = await call("POST", "/models/editor", me, { title: "Studio via bucket", uploadKey: key });
    assert.equal(res.statusCode, 201, res.body);
    const proj = await call("GET", `/models/${res.json().model.id}/project`, me);
    assert.equal(proj.statusCode, 200);
    assert.equal(proj.json().project.objects.length, 1);
  });
});
