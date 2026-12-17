import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ORIGIN, boot, cubeStl, multipart, signup } from "./helpers.js";

const json = { "content-type": "application/json", origin: ORIGIN };
type Ctx = Awaited<ReturnType<typeof boot>>;
let c: Ctx;
let owner: Awaited<ReturnType<typeof signup>>, buyer: typeof owner, admin: typeof owner;
let modelId = "", slug = "";

const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, who?: { cookies: Record<string, string> }, payload?: unknown) =>
  c.app.inject({ method, url, headers: json, cookies: who?.cookies, payload: payload as object | undefined });

before(async () => {
  c = await boot();
  owner = await signup(c.app, "maker");
  buyer = await signup(c.app, "buyer");
  admin = await signup(c.app, "boss");
  await c.sql`update users set role = 'admin' where username = 'boss'`;
});
after(async () => { await c.app.close(); await c.sql.end(); });

describe("model upload", () => {
  it("requires sign in", async () => {
    const m = multipart({ title: "Cube" }, { name: "cube.stl", data: cubeStl() });
    const res = await c.app.inject({ method: "POST", url: "/models", ...m });
    assert.equal(res.statusCode, 401);
  });

  it("rejects wrong content and unsupported types", async () => {
    const a = multipart({ title: "Fake" }, { name: "fake.stl", data: Buffer.from("this is not a model") });
    assert.equal((await c.app.inject({ method: "POST", url: "/models", ...a, cookies: owner.cookies })).statusCode, 400);
    const b = multipart({ title: "Script" }, { name: "x.exe", data: Buffer.from("MZ") });
    assert.equal((await c.app.inject({ method: "POST", url: "/models", ...b, cookies: owner.cookies })).statusCode, 400);
  });

  it("accepts an STL, measures it and checks it is watertight", async () => {
    const m = multipart({ title: "Test Cube", description: "10mm cube", tags: "#Cube, test" }, { name: "cube.stl", data: cubeStl(10) });
    const res = await c.app.inject({ method: "POST", url: "/models", ...m, cookies: owner.cookies });
    assert.equal(res.statusCode, 201, res.body);
    const model = res.json().model;
    modelId = model.id; slug = model.slug;
    assert.deepEqual(model.dimensionsMm, { x: 10, y: 10, z: 10 });
    assert.equal(model.hasPreview, true);
    assert.equal(model.visibility, "private");
    assert.deepEqual(model.tags, ["cube", "test"]);
    const detail = (await call("GET", `/models/${modelId}`, owner)).json();
    assert.equal(detail.model.stats.closedMesh, true);
    assert.equal(detail.model.stats.triangles, 12);
  });

  it("flags an open mesh instead of calling it printable", async () => {
    const open = cubeStl(10).subarray(0, 84 + 50 * 11);
    open.writeUInt32LE(11, 80);
    const m = multipart({ title: "Open mesh" }, { name: "open.stl", data: Buffer.from(open) });
    const res = await c.app.inject({ method: "POST", url: "/models", ...m, cookies: owner.cookies });
    const d = (await call("GET", `/models/${res.json().model.id}`, owner)).json();
    assert.equal(d.model.stats.closedMesh, false);
    assert.ok(d.model.stats.warnings.some((w: string) => w.includes("not watertight")));
  });

  it("serves a valid GLB preview", async () => {
    const res = await call("GET", `/models/${modelId}/preview`, owner);
    assert.equal(res.statusCode, 200);
    assert.equal(res.rawPayload.subarray(0, 4).toString(), "glTF");
  });
});

describe("privacy and permissions", () => {
  it("keeps private models private", async () => {
    assert.equal((await call("GET", `/models/${modelId}`, buyer)).statusCode, 404);
    assert.equal((await call("GET", `/models/${modelId}/preview`, buyer)).statusCode, 404);
    assert.equal((await call("GET", `/models/${modelId}/preview`)).statusCode, 404);
    const ex = (await call("GET", "/explore")).json();
    assert.equal(ex.models.length, 0);
  });

  it("only the owner can edit", async () => {
    assert.equal((await call("PATCH", `/models/${modelId}`, buyer, { title: "Hacked" })).statusCode, 404);
    assert.equal((await call("DELETE", `/models/${modelId}`, buyer)).statusCode, 404);
  });

  it("publishing makes it appear in Explore and search", async () => {
    const res = await call("PATCH", `/models/${modelId}`, owner, { visibility: "public", category: "gadgets" });
    assert.equal(res.statusCode, 200);
    assert.ok(res.json().model.publishedAt);
    assert.equal((await call("GET", "/explore")).json().models.length, 1);
    assert.equal((await call("GET", "/explore?q=cube")).json().models.length, 1);
    assert.equal((await call("GET", "/explore?q=nothing-matches")).json().models.length, 0);
    assert.equal((await call("GET", "/explore?category=gadgets")).json().models.length, 1);
    assert.equal((await call("GET", "/explore?printable=1")).json().models.length, 0);
  });

  it("blocks download unless the creator allows it; original file never listed for visitors", async () => {
    assert.equal((await call("GET", `/models/${modelId}/download`, buyer)).statusCode, 403);
    assert.equal((await call("GET", `/models/${modelId}/download`)).statusCode, 403);
    assert.equal((await call("GET", `/models/${modelId}/download`, owner)).statusCode, 200);
    const files = (await call("GET", `/models/${modelId}`, buyer)).json().files;
    assert.ok(files.every((f: { kind: string }) => f.kind !== "original"));
    await call("PATCH", `/models/${modelId}`, owner, { allowDownload: "free" });
    assert.equal((await call("GET", `/models/${modelId}/download`, buyer)).statusCode, 200);
    await call("PATCH", `/models/${modelId}`, owner, { allowDownload: "none" });
  });
});

describe("community", () => {
  it("likes, bookmarks, comments and follows are stored and counted", async () => {
    assert.equal((await call("POST", `/models/${modelId}/like`)).statusCode, 401);
    await call("POST", `/models/${modelId}/like`, buyer);
    await call("POST", `/models/${modelId}/like`, buyer); // idempotent
    await call("POST", `/models/${modelId}/bookmark`, buyer);
    const cm = await call("POST", `/models/${modelId}/comments`, buyer, { body: "Nice cube!" });
    assert.equal(cm.statusCode, 201);
    assert.equal((await call("POST", `/models/${modelId}/comments`, buyer, { body: "   " })).statusCode, 400);
    await call("POST", "/users/maker/follow", buyer);

    const d = (await call("GET", `/models/${slug}`, buyer)).json();
    assert.equal(d.model.likes, 1);
    assert.equal(d.model.comments, 1);
    assert.equal(d.viewer.liked, true);
    assert.equal(d.viewer.bookmarked, true);
    assert.equal((await call("GET", "/models/saved", buyer)).json().models.length, 1);

    const profile = (await call("GET", "/users/maker", buyer)).json();
    assert.equal(profile.creator.followers, 1);
    assert.equal(profile.creator.totalLikes, 1);
    assert.equal(profile.isFollowing, true);
    assert.equal((await call("POST", "/users/buyer/follow", buyer)).statusCode, 400);

    const notes = (await call("GET", "/notifications", owner)).json();
    assert.ok(notes.unread >= 2);
    await call("POST", "/notifications/read-all", owner);
    assert.equal((await call("GET", "/notifications", owner)).json().unread, 0);

    await call("DELETE", `/models/${modelId}/like`, buyer);
    assert.equal((await call("GET", `/models/${slug}`, buyer)).json().model.likes, 0);
  });

  it("only the author or an admin can delete a comment", async () => {
    const cm = (await call("POST", `/models/${modelId}/comments`, buyer, { body: "to delete" })).json().comment;
    assert.equal((await call("DELETE", `/comments/${cm.id}`, owner)).statusCode, 404);
    assert.equal((await call("DELETE", `/comments/${cm.id}`, buyer)).statusCode, 200);
  });
});

describe("print orders", () => {
  const order = (extra = {}) => ({
    modelId, material: "PLA", color: "Black", quantity: 2, scalePercent: 100,
    deliveryAddress: "House 1, Street 2, Lahore", phone: "03001234567", ...extra,
  });
  let orderId = "";

  it("respects the creator's print permission", async () => {
    assert.equal((await call("POST", "/orders", buyer, order())).statusCode, 403);
    await call("PATCH", `/models/${modelId}`, owner, { allowPrinting: "anyone" });
    assert.equal((await call("POST", "/orders", buyer, { ...order(), phone: "1" })).statusCode, 400);
    const res = await call("POST", "/orders", buyer, order());
    assert.equal(res.statusCode, 201);
    orderId = res.json().order.id;
  });

  it("follows quotation, approval and production, with a full trail", async () => {
    assert.equal((await call("POST", `/admin/orders/${orderId}/quote`, buyer, { amountPkr: 100 })).statusCode, 403);
    assert.equal((await call("POST", `/orders/${orderId}/approve`, buyer)).statusCode, 400); // no quote yet
    assert.equal((await call("POST", `/admin/orders/${orderId}/status`, admin, { status: "printing" })).statusCode, 400); // not approved
    assert.equal((await call("POST", `/admin/orders/${orderId}/quote`, admin, { amountPkr: 3500, note: "PLA, 2 pcs" })).statusCode, 200);
    assert.equal((await call("GET", `/orders/${orderId}`, owner)).statusCode, 404);
    assert.equal((await call("POST", `/orders/${orderId}/approve`, buyer)).statusCode, 200);
    // production needs a confirmed payment
    assert.equal((await call("POST", `/admin/orders/${orderId}/status`, admin, { status: "printing" })).statusCode, 400);
    const pay = await call("POST", "/payments", buyer, { orderId, method: "bank_transfer", reference: "TX-100200" });
    assert.equal(pay.statusCode, 201, pay.body);
    assert.equal((await call("POST", `/admin/payments/${pay.json().payment.id}`, admin, { action: "confirm" })).statusCode, 200);
    for (const s of ["printing", "quality_check", "dispatched", "delivered"]) {
      assert.equal((await call("POST", `/admin/orders/${orderId}/status`, admin, { status: s })).statusCode, 200);
    }
    const d = (await call("GET", `/orders/${orderId}`, buyer)).json();
    assert.equal(d.order.status, "delivered");
    assert.equal(d.order.quotedAmountPkr, 3500);
    assert.deepEqual(d.events.map((e: { toStatus: string }) => e.toStatus), ["requested", "quoted", "approved", "printing", "quality_check", "dispatched", "delivered"]);
    const notes = (await call("GET", "/notifications", buyer)).json();
    assert.ok(notes.notifications.some((n: { title: string }) => n.title.includes("Quotation ready")));
  });

  it("an order survives deletion of its model", async () => {
    const m = multipart({ title: "Temp" }, { name: "t.stl", data: cubeStl(5) });
    const t = (await c.app.inject({ method: "POST", url: "/models", ...m, cookies: owner.cookies })).json().model.id;
    const res = await call("POST", "/orders", owner, order({ modelId: t }));
    assert.equal(res.statusCode, 201);
    assert.equal((await call("DELETE", `/models/${t}`, owner)).statusCode, 200);
    const o = (await call("GET", `/orders/${res.json().order.id}`, owner)).json().order;
    assert.equal(o.modelTitle, "Temp");
    assert.equal(o.modelId, null);
  });
});

describe("custom requests", () => {
  let id = "";
  it("creates a request with validation and attaches a reference image", async () => {
    assert.equal((await call("POST", "/requests", buyer, { title: "x", description: "short" })).statusCode, 400);
    const res = await call("POST", "/requests", buyer, { title: "Moon lamp", description: "A moon shaped bedside lamp with my name", quantity: 1, deadline: "2027-01-20" });
    assert.equal(res.statusCode, 201);
    id = res.json().request.id;
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const up = await c.app.inject({ method: "POST", url: `/requests/${id}/files`, ...multipart({}, { name: "ref.png", data: png }), cookies: buyer.cookies });
    assert.equal(up.statusCode, 201, up.body);
    const bad = await c.app.inject({ method: "POST", url: `/requests/${id}/files`, ...multipart({}, { name: "ref.png", data: Buffer.from("not a png") }), cookies: buyer.cookies });
    assert.equal(bad.statusCode, 400);
    const fileId = up.json().file.id;
    assert.equal((await call("GET", `/requests/${id}/files/${fileId}`, buyer)).statusCode, 200);
    assert.equal((await call("GET", `/requests/${id}/files/${fileId}`, owner)).statusCode, 404);
  });

  it("only the customer and admins can see it", async () => {
    assert.equal((await call("GET", `/requests/${id}`, owner)).statusCode, 404);
    assert.equal((await call("GET", `/requests/${id}`, admin)).statusCode, 200);
    assert.equal((await call("GET", "/admin/requests", buyer)).statusCode, 403);
    assert.equal((await call("GET", "/admin/requests?status=new", admin)).json().requests.length, 1);
  });

  it("walks through quotation and approval with notifications", async () => {
    assert.equal((await call("POST", `/admin/requests/${id}/status`, admin, { status: "quotation_sent" })).statusCode, 400);
    await call("POST", `/admin/requests/${id}/status`, admin, { status: "design_in_progress" });
    assert.equal((await call("POST", `/requests/${id}/approve`, buyer)).statusCode, 400);
    assert.equal((await call("POST", `/admin/requests/${id}/status`, admin, { status: "quotation_sent", quotedAmountPkr: 6000, note: "Design + print" })).statusCode, 200);
    assert.equal((await call("POST", `/requests/${id}/approve`, owner)).statusCode, 404);
    assert.equal((await call("POST", `/requests/${id}/approve`, buyer)).statusCode, 200);
    const d = (await call("GET", `/requests/${id}`, buyer)).json();
    assert.equal(d.request.status, "approved");
    assert.equal(d.request.quotedAmountPkr, 6000);
    assert.deepEqual(d.events.map((e: { toStatus: string }) => e.toStatus), ["new", "design_in_progress", "quotation_sent", "approved"]);
    const n = (await call("GET", "/notifications", buyer)).json().notifications;
    assert.ok(n.some((x: { body: string | null }) => x.body?.includes("6,000")));
    assert.equal((await call("POST", `/requests/${id}/cancel`, buyer)).statusCode, 400); // approved: cannot cancel here
  });
});

describe("admin", () => {
  it("is closed to non-admins", async () => {
    for (const url of ["/admin/stats", "/admin/users", "/admin/models", "/admin/reports", "/admin/orders", "/admin/audit"]) {
      assert.equal((await call("GET", url, buyer)).statusCode, 403, url);
      assert.equal((await call("GET", url)).statusCode, 401, url);
    }
  });

  it("shows real counts", async () => {
    const s = (await call("GET", "/admin/stats", admin)).json().stats;
    assert.equal(s.users, 3);
    assert.equal(s.publicModels, 1);
    assert.equal(s.deliveredRevenuePkr, 3500);
  });

  it("handles reports, hiding and featuring", async () => {
    assert.equal((await call("POST", "/reports", buyer, { modelId, reason: "copyright", details: "This is mine" })).statusCode, 201);
    const rep = (await call("GET", "/admin/reports", admin)).json().reports;
    assert.equal(rep.length, 1);
    assert.equal(rep[0].modelTitle, "Test Cube");
    await call("POST", `/admin/models/${modelId}`, admin, { featured: true });
    await call("POST", `/admin/models/${modelId}`, admin, { hidden: true });
    assert.equal((await call("GET", "/explore")).json().models.length, 0);
    assert.equal((await call("GET", `/models/${modelId}`, buyer)).statusCode, 404);
    assert.equal((await call("GET", `/models/${modelId}`, owner)).statusCode, 200);
    await call("POST", `/admin/models/${modelId}`, admin, { hidden: false });
    assert.equal((await call("GET", "/explore")).json().models.length, 1);
    await call("POST", `/admin/reports/${rep[0].id}`, admin, { status: "resolved" });
    assert.equal((await call("GET", "/admin/stats", admin)).json().stats.openReports, 0);
  });

  it("suspending a user ends their session; admins cannot suspend themselves", async () => {
    const victim = await signup(c.app, "spammer");
    assert.equal((await call("GET", "/auth/me", victim)).json().user.username, "spammer");
    assert.equal((await call("POST", `/admin/users/${victim.id}`, admin, { status: "suspended" })).statusCode, 200);
    assert.equal((await call("GET", "/auth/me", victim)).json().user, null);
    assert.equal((await call("POST", `/admin/users/${admin.id}`, admin, { status: "suspended" })).statusCode, 400);
  });

  it("manages materials, and customers see only active ones", async () => {
    const res = await call("POST", "/admin/materials", admin, { name: "PLA", colors: ["Black", "White"] });
    assert.equal(res.statusCode, 201);
    assert.equal((await call("POST", "/admin/materials", admin, { name: "PLA" })).statusCode, 409);
    assert.equal((await call("GET", "/materials")).json().materials.length, 1);
    await call("POST", `/admin/materials/${res.json().material.id}/active`, admin, { active: false });
    assert.equal((await call("GET", "/materials")).json().materials.length, 0);
  });

  it("records an audit trail", async () => {
    const a = (await call("GET", "/admin/audit", admin)).json().actions;
    assert.ok(a.length >= 8);
    assert.ok(a.some((x: { action: string }) => x.action === "order.quote"));
  });
});
