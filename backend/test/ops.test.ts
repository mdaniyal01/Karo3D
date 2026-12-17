import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ORIGIN, boot, cubeStl, multipart, signup } from "./helpers.js";

const json = { "content-type": "application/json", origin: ORIGIN };
type Who = { id: string; cookies: Record<string, string> };
let c: Awaited<ReturnType<typeof boot>>;
let creator: Who, buyer: Who, admin: Who;
let outbox: { to: string; text: string }[];

const call = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, who?: Who, payload?: object) =>
  c.app.inject({ method, url, headers: json, cookies: who?.cookies, payload });

async function publishedModel(owner: Who, title: string, extra: object = {}) {
  const m = multipart({ title }, { name: "m.stl", data: cubeStl(15) });
  const id = (await c.app.inject({ method: "POST", url: "/models", ...m, cookies: owner.cookies })).json().model.id as string;
  await call("PATCH", `/models/${id}`, owner, { visibility: "public", ...extra });
  return id;
}

/** An order that the customer has approved, ready for payment. */
async function approvedOrder(modelId: string, amountPkr: number) {
  const res = await call("POST", "/orders", buyer, { modelId, material: "PLA", color: "Black", quantity: 1, deliveryAddress: "House 1, Street 2, Lahore", phone: "03001234567" });
  assert.equal(res.statusCode, 201, res.body);
  const id = res.json().order.id as string;
  await call("POST", `/admin/orders/${id}/quote`, admin, { amountPkr });
  await call("POST", `/orders/${id}/approve`, buyer);
  return id;
}

before(async () => {
  c = await boot();
  ({ outbox } = (await import("../src/lib/mail.js")) as unknown as { outbox: { to: string; text: string }[] });
  creator = await signup(c.app, "creator");
  buyer = await signup(c.app, "buyer");
  admin = await signup(c.app, "boss");
  await c.sql`update users set role = 'admin' where username = 'boss'`;
});
after(async () => { await c.app.close(); await c.sql.end(); });

describe("payments and finance", () => {
  let modelId = "";
  before(async () => { modelId = await publishedModel(creator, "Payable", { allowPrinting: "anyone" }); });

  it("opens payment only after the customer approves the quotation", async () => {
    const res = await call("POST", "/orders", buyer, { modelId, material: "PLA", color: "Black", quantity: 1, deliveryAddress: "House 1, Street 2, Lahore", phone: "03001234567" });
    const id = res.json().order.id;
    assert.equal((await call("POST", "/payments", buyer, { orderId: id, method: "bank_transfer", reference: "TX-0001" })).statusCode, 400);
    await call("POST", `/admin/orders/${id}/quote`, admin, { amountPkr: 2000 });
    assert.equal((await call("POST", "/payments", buyer, { orderId: id, method: "bank_transfer", reference: "TX-0001" })).statusCode, 400);
  });

  it("records a payment, blocks strangers and duplicates, and gates production", async () => {
    const id = await approvedOrder(modelId, 2000);
    assert.equal((await call("POST", "/payments", buyer, { orderId: id, method: "jazzcash", reference: "x" })).statusCode, 400);
    assert.equal((await call("POST", "/payments", creator, { orderId: id, method: "jazzcash", reference: "TX-777" })).statusCode, 404);
    const p = await call("POST", "/payments", buyer, { orderId: id, method: "jazzcash", reference: "JC-12345" });
    assert.equal(p.statusCode, 201);
    assert.equal(p.json().payment.amountPkr, 2000);
    assert.equal((await call("POST", "/payments", buyer, { orderId: id, method: "jazzcash", reference: "JC-99999" })).statusCode, 409);
    assert.equal((await call("GET", `/payments?orderId=${id}`, buyer)).json().payments.length, 1);
    assert.equal((await call("GET", `/payments?orderId=${id}`, creator)).json().payments.length, 0);
    // not confirmed yet
    assert.equal((await call("POST", `/admin/orders/${id}/status`, admin, { status: "printing" })).statusCode, 400);
    assert.equal((await call("POST", `/admin/payments/${p.json().payment.id}`, buyer, { action: "confirm" })).statusCode, 403);
    assert.equal((await call("POST", `/admin/payments/${p.json().payment.id}`, admin, { action: "confirm" })).statusCode, 200);
    assert.equal((await call("POST", `/admin/payments/${p.json().payment.id}`, admin, { action: "confirm" })).statusCode, 400);
    assert.equal((await call("POST", `/admin/orders/${id}/status`, admin, { status: "printing" })).statusCode, 200);
    assert.equal((await call("POST", `/admin/payments/${p.json().payment.id}`, admin, { action: "refund", note: "Customer cancelled" })).statusCode, 200);
  });

  it("lets a rejected payment be paid again; cash on delivery and an explicit override can start production", async () => {
    const b = await approvedOrder(modelId, 3000);
    const first = (await call("POST", "/payments", buyer, { orderId: b, method: "easypaisa", reference: "EP-FAKE1" })).json().payment.id;
    assert.equal((await call("POST", `/admin/payments/${first}`, admin, { action: "reject", note: "Not received" })).statusCode, 200);
    const second = (await call("POST", "/payments", buyer, { orderId: b, method: "bank_transfer", reference: "HBL-5551212" })).json().payment.id;
    await call("POST", `/admin/payments/${second}`, admin, { action: "confirm" });

    const cod = await approvedOrder(modelId, 1500);
    assert.equal((await call("POST", "/payments", buyer, { orderId: cod, method: "cash_on_delivery", reference: "COD" })).statusCode, 201);
    assert.equal((await call("POST", `/admin/orders/${cod}/status`, admin, { status: "printing" })).statusCode, 200);

    const free = await approvedOrder(modelId, 900);
    assert.equal((await call("POST", `/admin/orders/${free}/status`, admin, { status: "printing" })).statusCode, 400);
    assert.equal((await call("POST", `/admin/orders/${free}/status`, admin, { status: "printing", skipPaymentCheck: true })).statusCode, 200);
    const audit = (await call("GET", "/admin/audit", admin)).json().actions;
    assert.ok(audit.some((a: { action: string }) => a.action === "order.skip_payment_check"));
  });

  it("shows payment instructions and real finance totals", async () => {
    assert.equal((await call("PUT", "/admin/settings/payment-instructions", buyer, { instructions: "x" })).statusCode, 403);
    await call("PUT", "/admin/settings/payment-instructions", admin, { instructions: "HBL 1234-5678, Title: Karo3D" });
    assert.equal((await call("GET", "/payment-info", buyer)).json().instructions, "HBL 1234-5678, Title: Karo3D");
    assert.equal((await call("GET", "/payment-info")).statusCode, 401);
    const f = (await call("GET", "/admin/finance", admin)).json();
    assert.equal(f.confirmedPkr, 3000);
    assert.equal(f.refundedPkr, 2000);
    assert.equal(f.pendingCount, 1); // the COD order
    assert.equal(f.pendingPkr, 1500);
    assert.equal(f.byMethod[0].method, "bank_transfer");
    assert.equal(f.byMonth.length, 1);
    assert.equal((await call("GET", "/admin/finance", buyer)).statusCode, 403);
  });
});

describe("manufacturing", () => {
  let printerId = "", jobId = "", orderId = "";
  before(async () => {
    const m = await publishedModel(creator, "Queue me", { allowPrinting: "anyone" });
    orderId = await approvedOrder(m, 2500);
    const p = (await call("POST", "/payments", buyer, { orderId, method: "bank_transfer", reference: "Q-123456" })).json().payment.id;
    await call("POST", `/admin/payments/${p}`, admin, { action: "confirm" });
    await call("POST", `/admin/orders/${orderId}/status`, admin, { status: "printing" });
  });

  it("manages printers (admin only, unique names)", async () => {
    assert.equal((await call("POST", "/admin/printers", buyer, { name: "Mine" })).statusCode, 403);
    const res = await call("POST", "/admin/printers", admin, { name: "Bambu P1S", model: "P1S", materials: ["PLA", "PETG"], colors: ["Black"], buildVolume: "256x256x256" });
    assert.equal(res.statusCode, 201);
    printerId = res.json().printer.id;
    assert.equal((await call("POST", "/admin/printers", admin, { name: "Bambu P1S" })).statusCode, 409);
  });

  it("runs a job through queue, print and completion, and moves the order to quality check", async () => {
    const res = await call("POST", "/admin/jobs", admin, { orderId, estimatedMinutes: 90, estimatedGrams: 40 });
    assert.equal(res.statusCode, 201, res.body);
    jobId = res.json().job.id;
    assert.equal(res.json().job.title, "Queue me");
    assert.equal((await call("POST", `/admin/jobs/${jobId}`, admin, { action: "complete" })).statusCode, 400); // not printing
    assert.equal((await call("POST", `/admin/jobs/${jobId}`, admin, { action: "start" })).statusCode, 400); // no printer
    assert.equal((await call("POST", `/admin/jobs/${jobId}`, admin, { action: "start", printerId })).statusCode, 200);
    const printing = (await call("GET", "/admin/jobs?status=printing", admin)).json().jobs[0];
    assert.ok(printing.estimatedFinish);
    const second = (await call("POST", "/admin/jobs", admin, { title: "Another" })).json().job.id;
    assert.equal((await call("POST", `/admin/jobs/${second}`, admin, { action: "start", printerId })).statusCode, 409); // printer busy
    assert.equal((await call("POST", `/admin/jobs/${jobId}`, admin, { action: "complete", actualGrams: 43 })).statusCode, 200);
    const o = (await call("GET", `/orders/${orderId}`, admin)).json();
    assert.equal(o.order.status, "quality_check");
    assert.ok(o.events.some((e: { note: string | null }) => e.note === "Print job completed"));
    assert.ok((await call("GET", "/notifications", buyer)).json().notifications.some((n: { title: string }) => n.title.includes("Quality check")));
    // second job can now start, fail (needs a reason), and be queued again
    assert.equal((await call("POST", `/admin/jobs/${second}`, admin, { action: "start", printerId })).statusCode, 200);
    assert.equal((await call("POST", `/admin/jobs/${second}`, admin, { action: "fail" })).statusCode, 400);
    assert.equal((await call("POST", `/admin/jobs/${second}`, admin, { action: "fail", failureReason: "Spaghetti, bed adhesion" })).statusCode, 200);
    assert.equal((await call("POST", `/admin/jobs/${second}`, admin, { action: "requeue" })).statusCode, 200);
    assert.equal((await call("POST", `/admin/jobs/${second}`, admin, { action: "cancel" })).statusCode, 200);
    // one more job that fails and stays failed
    const fourth = (await call("POST", "/admin/jobs", admin, { title: "Fourth" })).json().job.id;
    assert.equal((await call("POST", `/admin/jobs/${fourth}`, admin, { action: "start", printerId })).statusCode, 200);
    assert.equal((await call("POST", `/admin/jobs/${fourth}`, admin, { action: "fail", failureReason: "Filament ran out" })).statusCode, 200);
  });

  it("will not start on a printer in maintenance, and reports real stats", async () => {
    await call("POST", `/admin/printers/${printerId}`, admin, { status: "maintenance" });
    const j = (await call("POST", "/admin/jobs", admin, { title: "Third" })).json().job.id;
    assert.equal((await call("POST", `/admin/jobs/${j}`, admin, { action: "start", printerId })).statusCode, 400);
    const s = (await call("GET", "/admin/manufacturing/stats", admin)).json().stats;
    assert.equal(s.completed, 1);
    assert.equal(s.failed, 1);
    assert.equal(s.failureRatePercent, 50);
    assert.equal(s.gramsUsed, 43);
    assert.equal(s.printersActive, 0);
    assert.equal((await call("GET", "/admin/jobs", buyer)).statusCode, 403);
  });
});

describe("challenges", () => {
  const hour = 3600_000;
  let openId = "", closedId = "", publicModel = "", privateModel = "", subId = "";

  before(async () => {
    publicModel = await publishedModel(creator, "Lamp entry");
    const m = multipart({ title: "Secret" }, { name: "s.stl", data: cubeStl(8) });
    privateModel = (await c.app.inject({ method: "POST", url: "/models", ...m, cookies: creator.cookies })).json().model.id;
  });

  it("only admins create challenges, and dates must make sense", async () => {
    const body = { title: "Futuristic desk lamp", brief: "Design a futuristic desk lamp that can be printed.", prize: "PKR 5,000 print credit", startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + 24 * hour) };
    assert.equal((await call("POST", "/admin/challenges", buyer, body)).statusCode, 403);
    assert.equal((await call("POST", "/admin/challenges", admin, { ...body, endsAt: body.startsAt })).statusCode, 400);
    openId = (await call("POST", "/admin/challenges", admin, body)).json().challenge.id;
    closedId = (await call("POST", "/admin/challenges", admin, { ...body, title: "Old challenge", startsAt: new Date(Date.now() - 48 * hour), endsAt: new Date(Date.now() - 24 * hour) })).json().challenge.id;
    const list = (await call("GET", "/challenges")).json().challenges;
    assert.equal(list.find((x: { id: string }) => x.id === openId).state, "open");
    assert.equal(list.find((x: { id: string }) => x.id === closedId).state, "closed");
  });

  it("accepts only your own public models, once", async () => {
    assert.equal((await call("POST", `/challenges/${openId}/submit`, creator, { modelId: privateModel })).statusCode, 400);
    assert.equal((await call("POST", `/challenges/${openId}/submit`, buyer, { modelId: publicModel })).statusCode, 404);
    const ok = await call("POST", `/challenges/${openId}/submit`, creator, { modelId: publicModel });
    assert.equal(ok.statusCode, 201);
    subId = ok.json().submission.id;
    assert.equal((await call("POST", `/challenges/${openId}/submit`, creator, { modelId: publicModel })).statusCode, 409);
    assert.equal((await call("POST", `/challenges/${closedId}/submit`, creator, { modelId: publicModel })).statusCode, 400);
  });

  it("counts votes, blocks self votes, and keeps one vote per person", async () => {
    assert.equal((await call("POST", `/challenges/${openId}/vote`, undefined, { submissionId: subId })).statusCode, 401);
    assert.equal((await call("POST", `/challenges/${openId}/vote`, creator, { submissionId: subId })).statusCode, 400);
    await call("POST", `/challenges/${openId}/vote`, buyer, { submissionId: subId });
    await call("POST", `/challenges/${openId}/vote`, buyer, { submissionId: subId });
    let d = (await call("GET", `/challenges/${openId}`, buyer)).json();
    assert.equal(d.submissions[0].votes, 1);
    assert.equal(d.submissions[0].voted, true);
    await call("DELETE", `/challenges/${openId}/vote`, buyer, { submissionId: subId });
    d = (await call("GET", `/challenges/${openId}`, buyer)).json();
    assert.equal(d.submissions[0].votes, 0);
  });

  it("picks a winner only after the end, and tells them", async () => {
    assert.equal((await call("POST", `/admin/challenges/${openId}/winner`, admin, { submissionId: subId })).statusCode, 400);
    const [row] = await c.sql`insert into challenge_submissions (challenge_id, model_id, user_id) values (${closedId}, ${publicModel}, ${creator.id}) returning id`;
    assert.equal((await call("POST", `/admin/challenges/${closedId}/winner`, buyer, { submissionId: row!.id })).statusCode, 403);
    assert.equal((await call("POST", `/admin/challenges/${closedId}/winner`, admin, { submissionId: row!.id })).statusCode, 200);
    const d = (await call("GET", `/challenges/${closedId}`)).json();
    assert.equal(d.submissions[0].isWinner, true);
    assert.ok((await call("GET", "/notifications", creator)).json().notifications.some((n: { title: string }) => n.title.startsWith("You won")));
  });
});

describe("remix", () => {
  it("copies a model only when the creator allows it, crediting the original", async () => {
    const id = await publishedModel(creator, "Remixable");
    assert.equal((await call("POST", `/models/${id}/remix`, buyer)).statusCode, 403);
    assert.equal((await call("POST", `/models/${id}/remix`)).statusCode, 401);
    await call("PATCH", `/models/${id}`, creator, { allowRemix: true });
    const res = await call("POST", `/models/${id}/remix`, buyer);
    assert.equal(res.statusCode, 201, res.body);
    const copy = res.json().model;
    assert.equal(copy.title, "Remix of Remixable");
    assert.equal(copy.ownerUsername, "buyer");
    assert.equal(copy.visibility, "private");
    assert.deepEqual(copy.dimensionsMm, { x: 15, y: 15, z: 15 });
    const d = (await call("GET", `/models/${copy.id}`, buyer)).json();
    assert.equal(d.remixOf.title, "Remixable");
    assert.equal(d.remixOf.ownerUsername, "creator");
    assert.ok((await call("GET", "/notifications", creator)).json().notifications.some((n: { title: string }) => n.title.includes("remixed")));
    assert.equal((await call("GET", `/models/${copy.id}`, creator)).statusCode, 404); // the copy is private
  });

  it("remixes a studio design with its editable project", async () => {
    const project = { version: 1, objects: [{ id: "a", name: "Cube", kind: "cube", position: [0, 5, 0], rotation: [0, 0, 0], scale: [10, 10, 10], color: "#cccccc" }] };
    const made = await call("POST", "/models/editor", creator, { title: "Studio base", project, stlBase64: cubeStl(10).toString("base64") });
    const id = made.json().model.id;
    await call("PATCH", `/models/${id}`, creator, { visibility: "public", allowRemix: true });
    const res = await call("POST", `/models/${id}/remix`, buyer);
    assert.equal(res.statusCode, 201, res.body);
    assert.equal((await call("GET", `/models/${res.json().model.id}/project`, buyer)).statusCode, 200);
  });

  it("will not remix a private model", async () => {
    const m = multipart({ title: "Hidden" }, { name: "h.stl", data: cubeStl(6) });
    const id = (await c.app.inject({ method: "POST", url: "/models", ...m, cookies: creator.cookies })).json().model.id;
    await call("PATCH", `/models/${id}`, creator, { allowRemix: true });
    assert.equal((await call("POST", `/models/${id}/remix`, buyer)).statusCode, 404);
  });
});

describe("passwords", () => {
  const tokenFrom = (text: string) => /token=([\w-]+)/.exec(text)![1]!;

  it("sends a reset link only to real accounts, but answers everyone the same", async () => {
    outbox.length = 0;
    const a = await call("POST", "/auth/forgot", undefined, { email: "nobody@example.com" });
    const b = await call("POST", "/auth/forgot", undefined, { email: "buyer@example.com" });
    assert.equal(a.statusCode, 200); assert.equal(b.statusCode, 200);
    assert.deepEqual(a.json(), b.json());
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0]!.to, "buyer@example.com");
  });

  it("resets the password once, signs out old sessions, and rejects bad or reused links", async () => {
    const token = tokenFrom(outbox[0]!.text);
    assert.equal((await call("POST", "/auth/reset", undefined, { token, password: "short" })).statusCode, 400);
    assert.equal((await call("POST", "/auth/reset", undefined, { token: "x".repeat(43), password: "brand new pass" })).statusCode, 400);
    assert.equal((await call("GET", "/auth/me", buyer)).json().user.username, "buyer");
    assert.equal((await call("POST", "/auth/reset", undefined, { token, password: "brand new pass" })).statusCode, 200);
    assert.equal((await call("GET", "/auth/me", buyer)).json().user, null);
    assert.equal((await call("POST", "/auth/reset", undefined, { token, password: "another pass 1" })).statusCode, 400);
    assert.equal((await call("POST", "/auth/login", undefined, { email: "buyer@example.com", password: "password123" })).statusCode, 401);
    const login = await call("POST", "/auth/login", undefined, { email: "buyer@example.com", password: "brand new pass" });
    assert.equal(login.statusCode, 200);
    buyer = { id: buyer.id, cookies: { karo3d_session: login.cookies.find((x) => x.name === "karo3d_session")!.value } };
  });

  it("rejects an expired link", async () => {
    outbox.length = 0;
    await call("POST", "/auth/forgot", undefined, { email: "buyer@example.com" });
    await c.sql`update password_resets set expires_at = now() - interval '1 minute'`;
    assert.equal((await call("POST", "/auth/reset", undefined, { token: tokenFrom(outbox[0]!.text), password: "whatever 123" })).statusCode, 400);
  });

  it("changes the password for a signed-in user only with the current one", async () => {
    assert.equal((await call("POST", "/auth/change-password", undefined, { currentPassword: "a", newPassword: "newer password" })).statusCode, 401);
    assert.equal((await call("POST", "/auth/change-password", buyer, { currentPassword: "wrong one", newPassword: "newer password" })).statusCode, 400);
    assert.equal((await call("POST", "/auth/change-password", buyer, { currentPassword: "brand new pass", newPassword: "newer password" })).statusCode, 200);
    assert.equal((await call("POST", "/auth/login", undefined, { email: "buyer@example.com", password: "newer password" })).statusCode, 200);
  });

  it("lets an admin create a reset link to share by hand", async () => {
    // changing a password signs the user out everywhere, so sign in again first
    const again = await call("POST", "/auth/login", undefined, { email: "buyer@example.com", password: "newer password" });
    buyer = { id: buyer.id, cookies: { karo3d_session: again.cookies.find((x) => x.name === "karo3d_session")!.value } };
    assert.equal((await call("POST", `/admin/users/${creator.id}/reset-link`, buyer)).statusCode, 403);
    const res = await call("POST", `/admin/users/${creator.id}/reset-link`, admin);
    assert.equal(res.statusCode, 200);
    const token = tokenFrom(res.json().url);
    assert.equal((await call("POST", "/auth/reset", undefined, { token, password: "creator new pass" })).statusCode, 200);
    assert.equal((await call("POST", "/auth/login", undefined, { email: "creator@example.com", password: "creator new pass" })).statusCode, 200);
  });
});
