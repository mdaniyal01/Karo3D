import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import { execSync } from "node:child_process";

const WEB = "http://localhost:3000";
const results = [];
const problems = [];
const step = async (name, fn) => {
  try { await fn(); results.push(`PASS ${name}`); }
  catch (e) { results.push(`FAIL ${name}: ${String(e.message).split("\n")[0]}`); await page.screenshot({ path: `shots/fail-${results.length}.png` }).catch(() => {}); }
};

const cube = (s) => {
  const v = [[0,0,0],[s,0,0],[s,s,0],[0,s,0],[0,0,s],[s,0,s],[s,s,s],[0,s,s]];
  const t = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  const b = Buffer.alloc(84 + 50 * 12); b.writeUInt32LE(12, 80);
  t.forEach((tr, i) => tr.forEach((vi, j) => v[vi].forEach((c, k) => b.writeFloatLE(c, 84 + i * 50 + 12 + (j * 3 + k) * 4))));
  return b;
};

const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], headless: true });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push("console: " + m.text().slice(0, 200)); });

await step("home page renders", async () => { await page.goto(WEB); await page.getByRole("heading", { name: /Turn an idea/ }).waitFor(); await page.screenshot({ path: "shots/home.png" }); });

await step("signup then land in studio", async () => {
  await page.goto(WEB + "/signup");
  await page.getByLabel("Email").fill("daniyal@example.com");
  await page.getByLabel("Username").fill("daniyal");
  await page.getByLabel("Password").fill("password123");
  await page.locator("form button[type=submit]").click();
  await page.waitForURL("**/studio");
  await page.getByText("Signed in as @daniyal").waitFor();
});

await step("header shows signed-in state", async () => { await page.getByRole("link", { name: "@daniyal" }).waitFor(); });

await step("upload STL, see model page with 3D canvas", async () => {
  await page.goto(WEB + "/create/upload");
  await page.setInputFiles("input[type=file]", { name: "cube.stl", mimeType: "model/stl", buffer: cube(25) });
  await page.getByLabel("Title").fill("Test Cube");
  await page.getByLabel("Description").fill("A 25mm calibration cube");
  await page.getByLabel("Tags").fill("cube, calibration");
  await page.getByRole("button", { name: "Upload" }).click();
  await page.waitForURL(/\/models\//);
  await page.getByRole("heading", { name: "Test Cube" }).waitFor();
  await page.getByText("25 × 25 × 25 mm").first().waitFor();
  await page.getByText("Yes (basic check)").waitFor();
  await page.locator("canvas").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "shots/model-private.png" });
});

await step("publish and allow printing", async () => {
  await page.getByLabel("Visibility").selectOption("public");
  await page.getByLabel("Who can order a physical print").selectOption("anyone");
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByText("Saved.").waitFor();
});

await step("explore and marketplace list it", async () => {
  await page.goto(WEB + "/explore");
  await page.getByRole("heading", { name: "Test Cube" }).waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "shots/explore.png" });
  await page.goto(WEB + "/marketplace");
  await page.getByRole("heading", { name: "Test Cube" }).waitFor();
  await page.goto(WEB + "/explore?q=calibration");
  await page.getByRole("heading", { name: "Test Cube" }).waitFor();
});

await step("like, save and comment", async () => {
  await page.goto(WEB + "/explore");
  await page.getByRole("heading", { name: "Test Cube" }).click();
  await page.waitForURL(/\/models\//);
  await page.getByRole("button", { name: /^Like/ }).click();
  await page.getByRole("button", { name: /^Liked/ }).waitFor();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByLabel("Add a comment").fill("Great calibration cube");
  await page.getByRole("button", { name: "Post comment" }).click();
  await page.getByText("Great calibration cube").waitFor();
});

await step("place a print order", async () => {
  await page.getByRole("link", { name: "Print this model" }).click();
  await page.waitForURL(/orders\/new/);
  await page.getByLabel("Material").fill("PLA");
  await page.getByLabel("Colour").fill("Black");
  await page.getByLabel("Delivery address").fill("House 12, Street 4, Gulberg, Lahore");
  await page.getByLabel("Phone").fill("03001234567");
  await page.getByRole("button", { name: "Request quotation" }).click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  await page.getByText("We are reviewing your model").waitFor();
});

await step("submit a custom request with an image", async () => {
  await page.goto(WEB + "/request");
  await page.getByLabel("What do you want made?").fill("Moon lamp with name");
  await page.getByLabel("Describe it").fill("A moon shaped bedside lamp with the name Ayesha on it, about 15 cm tall.");
  const png = Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), Buffer.alloc(40)]);
  await page.setInputFiles("input[aria-label='Attach files']", { name: "ref.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Submit request" }).click();
  await page.waitForURL(/\/requests\/[0-9a-f-]{36}$/);
  await page.getByText("Request status: New").waitFor();
  await page.getByRole("link", { name: "ref.png" }).waitFor();
});

await step("non-admin is kept out of admin", async () => { await page.goto(WEB + "/admin"); await page.getByText("Admin only").waitFor(); });

execSync(`su postgres -c "psql -q -d karo_test -c \\"update users set role='admin' where username='daniyal'\\""`);

await step("admin sees real counts", async () => {
  await page.goto(WEB + "/admin");
  await page.getByText("Needs your attention").waitFor();
  await page.getByText("New requests").waitFor();
  await page.screenshot({ path: "shots/admin.png" });
});

await step("admin sends quotation for the order", async () => {
  await page.goto(WEB + "/admin/orders");
  await page.getByRole("link", { name: "Test Cube" }).click();
  await page.waitForURL(/admin\/orders\/[0-9a-f-]{36}/);
  await page.getByLabel("Amount (PKR)").fill("3500");
  await page.getByRole("button", { name: "Send quotation" }).click();
  await page.getByText("Quotation sent to the customer.").waitFor();
});

await step("admin quotes the custom request", async () => {
  await page.goto(WEB + "/admin/requests");
  await page.getByRole("link", { name: "Moon lamp with name" }).click();
  await page.waitForURL(/admin\/requests\/[0-9a-f-]{36}/);
  await page.getByLabel("Status", { exact: true }).selectOption("quotation_sent");
  await page.getByLabel("Quotation (PKR)").fill("6000");
  await page.getByRole("button", { name: "Save and notify" }).click();
  await page.getByText("Updated. The customer has been notified.").waitFor();
});

await step("customer sees quotation and notification, approves", async () => {
  await page.goto(WEB + "/studio");
  await page.getByRole("tab", { name: "My requests" }).click();
  await page.getByText("Moon lamp with name").click();
  await page.getByText("PKR 6,000").first().waitFor();
  await page.getByRole("button", { name: "Approve quotation" }).click();
  await page.getByText("Request status: Approved").waitFor();
  await page.getByRole("button", { name: /Notifications/ }).click();
  await page.getByText(/Quotation ready: Test Cube/).waitFor();
});

await step("3D studio: add shapes, join, export-ready, save", async () => {
  await page.goto(WEB + "/create/studio");
  await page.locator("canvas").first().waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Cube", exact: true }).click();
  await page.getByRole("button", { name: "Sphere", exact: true }).click();
  await page.locator("ul button", { hasText: "Cube" }).click();
  await page.locator("ul button", { hasText: "Sphere" }).click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Join" }).click();
  await page.locator("ul button", { hasText: "Combined" }).waitFor();
  await page.getByLabel("Design title").fill("E2E bracket");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "shots/studio.png" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Saved to your studio.").waitFor({ timeout: 20000 });
  await page.getByRole("link", { name: "Open model page" }).click();
  await page.getByRole("heading", { name: "E2E bracket" }).waitFor();
  await page.getByRole("link", { name: "Edit in studio" }).waitFor();
});

await step("reopen saved design in studio", async () => {
  await page.getByRole("link", { name: "Edit in studio" }).click();
  await page.locator("ul button", { hasText: "Combined" }).waitFor({ timeout: 15000 });
});

await step("mobile layout has no sideways scroll", async () => {
  const m = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const mp = await m.newPage();
  await mp.goto(WEB + "/explore"); await mp.waitForTimeout(1500);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  await mp.screenshot({ path: "shots/mobile-explore.png" });
  await mp.goto(WEB); const o2 = await mp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (overflow || o2) throw new Error("horizontal overflow on mobile");
});

await browser.close();
console.log(results.join("\n"));
console.log("\nBrowser problems:", problems.length ? "\n" + [...new Set(problems)].join("\n") : "none");
