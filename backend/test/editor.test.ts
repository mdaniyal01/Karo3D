import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ORIGIN, boot, cubeStl, signup } from "./helpers.js";

const json = { "content-type": "application/json", origin: ORIGIN };
let c: Awaited<ReturnType<typeof boot>>;
let me: Awaited<ReturnType<typeof signup>>, other: typeof me;
let id = "";

const project = { version: 1, objects: [{ id: "a", name: "Cube", kind: "cube", position: [0, 5, 0], rotation: [0, 0, 0], scale: [10, 10, 10], color: "#cccccc" }] };
const save = (cookies: object, payload: object, method: "POST" | "PUT" = "POST", url = "/models/editor") =>
  c.app.inject({ method, url, headers: json, cookies: cookies as Record<string, string>, payload });

before(async () => { c = await boot(); me = await signup(c.app, "designer1"); other = await signup(c.app, "visitor1"); });
after(async () => { await c.app.close(); await c.sql.end(); });

describe("editor projects", () => {
  it("saves a design as a project plus a printable mesh, in the same library", async () => {
    const res = await save(me.cookies, { title: "My bracket", project, stlBase64: cubeStl(10).toString("base64") });
    assert.equal(res.statusCode, 201, res.body);
    id = res.json().model.id;
    assert.deepEqual(res.json().model.dimensionsMm, { x: 10, y: 10, z: 10 });
    const d = (await c.app.inject({ method: "GET", url: `/models/${id}`, cookies: me.cookies })).json();
    assert.equal(d.model.source, "editor");
    assert.deepEqual(d.files.map((f: { kind: string }) => f.kind).sort(), ["export_stl", "preview_glb", "project"]);
    assert.equal(d.model.stats.closedMesh, true);
  });

  it("rejects empty designs, bad meshes and anonymous saves", async () => {
    assert.equal((await save(me.cookies, { title: "Empty", project: { version: 1, objects: [] }, stlBase64: cubeStl().toString("base64") })).statusCode, 400);
    assert.equal((await save(me.cookies, { title: "Bad", project, stlBase64: Buffer.from("junk").toString("base64") })).statusCode, 400);
    assert.equal((await save({}, { title: "Anon", project, stlBase64: cubeStl().toString("base64") })).statusCode, 401);
  });

  it("only the owner can open the project or re-save it", async () => {
    assert.equal((await c.app.inject({ method: "GET", url: `/models/${id}/project`, cookies: me.cookies })).statusCode, 200);
    assert.equal((await c.app.inject({ method: "GET", url: `/models/${id}/project`, cookies: other.cookies })).statusCode, 404);
    assert.equal((await save(other.cookies, { title: "x1", project, stlBase64: cubeStl().toString("base64") }, "PUT", `/models/${id}/editor`)).statusCode, 404);
  });

  it("re-saving updates the same model", async () => {
    const res = await save(me.cookies, { title: "My bracket v2", project, stlBase64: cubeStl(20).toString("base64") }, "PUT", `/models/${id}/editor`);
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().model.dimensionsMm, { x: 20, y: 20, z: 20 });
    assert.equal(res.json().model.id, id);
    const files = (await c.app.inject({ method: "GET", url: `/models/${id}`, cookies: me.cookies })).json().files;
    assert.equal(files.length, 3);
  });

  it("downloads the exported STL for the owner", async () => {
    const res = await c.app.inject({ method: "GET", url: `/models/${id}/download`, cookies: me.cookies });
    assert.equal(res.statusCode, 200);
    assert.equal(res.rawPayload.length, 84 + 50 * 12);
  });
});
