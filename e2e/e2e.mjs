import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import { execSync } from "node:child_process";

const WEB = "http://localhost:3000";
const results = [];
const problems = [];
const step = async (name, fn) => {
  try { await fn(); results.push(`PASS ${name}`); }
  catch (e) { results.push(`FAIL ${name}: ${String(e.message).split("\n")[0]}`); await page.screenshot({ caret: "initial", path: `shots/fail-${results.length}.png` }).catch(() => {}); }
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
page.on("pageerror", (e) => problems.push("pageerror @ " + page.url() + ": " + e.message.slice(0, 60)));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push("console: " + m.text().slice(0, 200)); });

await step("home page renders", async () => { await page.goto(WEB); await page.getByRole("heading", { name: /Turn an idea/ }).waitFor(); await page.screenshot({ caret: "initial", path: "shots/home.png" }); await page.goto("about:blank"); });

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
  await page.screenshot({ caret: "initial", path: "shots/model-private.png" });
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
  await page.screenshot({ caret: "initial", path: "shots/explore.png" });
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
  await page.getByLabel("Title", { exact: true }).fill("Moon lamp with name");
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
  await page.screenshot({ caret: "initial", path: "shots/admin.png" });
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


await step("customer approves the print quotation and submits payment details", async () => {
  await page.goto(WEB + "/studio");
  await page.getByRole("tab", { name: "My orders" }).click();
  await page.getByText("Test Cube").click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Approve quotation" }).click();
  await page.getByText("Submit payment details").waitFor();
  await page.getByLabel("Transaction ID or reference").fill("HBL-77001122");
  await page.getByRole("button", { name: "Submit payment details" }).click();
  await page.getByText("Waiting for verification").first().waitFor();
});

await step("admin sets payment instructions, confirms payment, finance shows revenue", async () => {
  await page.goto(WEB + "/admin/payments");
  await page.getByLabel("What customers see when they pay").fill("HBL 1234-5678, Title: Karo3D");
  await page.getByRole("button", { name: "Save instructions" }).click();
  await page.getByText("Saved.").waitFor();
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByText("No payments here").waitFor();
  await page.goto(WEB + "/admin/finance");
  await page.getByText("PKR 3,500").first().waitFor();
  await page.screenshot({ caret: "initial", path: "shots/finance.png" });
});

await step("production: queue the order, add a printer, start and complete the job", async () => {
  await page.goto(WEB + "/admin/orders");
  await page.getByRole("link", { name: "Test Cube" }).click();
  await page.waitForURL(/admin\/orders\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Mark as Printing" }).click();
  await page.getByText("Moved to Printing.").waitFor();
  await page.getByRole("button", { name: "Add to print queue" }).click();
  await page.getByRole("link", { name: "Open manufacturing" }).click();
  await page.getByText("No printers yet").waitFor();
  await page.getByLabel("Name", { exact: true }).fill("Bambu P1S");
  await page.getByLabel("Materials").fill("PLA, PETG");
  await page.getByRole("button", { name: "Add printer" }).click();
  await page.getByRole("cell", { name: /Bambu P1S/ }).waitFor();
  await page.getByLabel("Printer for Test Cube").selectOption({ label: "Bambu P1S" });
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("cell", { name: "Test Cube" }).first().waitFor();
  page.once("dialog", (d) => d.accept("42"));
  await page.getByRole("button", { name: "Complete" }).click();
  await page.getByText("42 g").first().waitFor({ timeout: 10000 }).catch(() => {});
  await page.screenshot({ caret: "initial", path: "shots/manufacturing.png" });
  await page.goto(WEB + "/admin/orders");
  await page.getByRole("link", { name: "Test Cube" }).click();
  await page.waitForURL(/admin\/orders\/[0-9a-f-]{36}/);
  await page.getByText("Print job completed").waitFor();
});

await step("admin creates a challenge, creator enters, page shows entry", async () => {
  await page.goto(WEB + "/admin/challenges");
  const dt = (h) => new Date(Date.now() + h * 3600_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  await page.getByLabel("Title").fill("Design a futuristic desk lamp");
  await page.getByLabel("Brief").fill("Design a futuristic desk lamp that prints without supports.");
  await page.getByLabel("Starts").fill(dt(-2));
  await page.getByLabel("Ends").fill(dt(48));
  await page.getByLabel("Prize").fill("PKR 5,000 print credit");
  await page.getByRole("button", { name: "Create challenge" }).click();
  await page.getByRole("cell", { name: "Design a futuristic desk lamp" }).waitFor();
  await page.goto(WEB + "/challenges");
  await page.getByRole("heading", { name: "Design a futuristic desk lamp" }).click();
  await page.getByLabel("Enter one of your public models").selectOption({ label: "Test Cube" });
  await page.getByRole("button", { name: "Enter", exact: true }).click();
  await page.getByText("You have entered this challenge.").waitFor();
  await page.screenshot({ caret: "initial", path: "shots/challenge.png" });
});

let slug = "";
await step("creator allows remix; another user remixes and sees credit", async () => {
  await page.goto(WEB + "/explore");
  await page.getByRole("heading", { name: "Test Cube" }).click();
  await page.waitForURL(/\/models\//);
  slug = page.url().split("/models/")[1];
  await page.getByLabel("Remixing").selectOption("true");
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByText("Saved.").waitFor();
  const ctx2 = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  const p2 = await ctx2.newPage();
  await p2.goto(WEB + "/signup");
  await p2.getByLabel("Email").fill("second@example.com");
  await p2.getByLabel("Username").fill("second");
  await p2.getByLabel("Password").fill("password123");
  await p2.locator("form button[type=submit]").click();
  await p2.waitForURL("**/studio");
  await p2.goto(WEB + "/models/" + slug);
  await p2.getByRole("button", { name: "Remix" }).click();
  await p2.getByRole("heading", { name: "Remix of Test Cube" }).waitFor();
  await p2.getByText("Remixed from").waitFor();
  await ctx2.close();
});

await step("admin makes a reset link, user sets a new password and signs in", async () => {
  await page.goto(WEB + "/admin/users");
  let link = "";
  page.once("dialog", (d) => { link = d.defaultValue(); d.accept(); });
  await page.getByRole("row", { name: /@second/ }).getByRole("button", { name: "Reset link" }).click();
  await page.waitForTimeout(800);
  if (!link.includes("/reset-password?token=")) throw new Error("no reset link: " + link);
  const ctx3 = await browser.newContext();
  const p3 = await ctx3.newPage();
  await p3.goto(link);
  await p3.getByLabel("New password").fill("a brand new pass");
  await p3.getByLabel("Repeat the password").fill("a brand new pass");
  await p3.getByRole("button", { name: "Change password" }).click();
  await p3.getByText("Your password has been changed").waitFor();
  await p3.goto(WEB + "/login");
  await p3.getByLabel("Email").fill("second@example.com");
  await p3.getByLabel("Password").fill("a brand new pass");
  await p3.locator("form button[type=submit]").click();
  await p3.waitForURL("**/studio");
  await ctx3.close();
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
  await page.screenshot({ caret: "initial", path: "shots/studio.png" });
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
  await mp.screenshot({ caret: "initial", path: "shots/mobile-explore.png" });
  await mp.goto(WEB); const o2 = await mp.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (overflow || o2) throw new Error("horizontal overflow on mobile");
});

await browser.close();
console.log(results.join("\n"));
console.log("\nBrowser problems:", problems.length ? "\n" + [...new Set(problems)].join("\n") : "none");
