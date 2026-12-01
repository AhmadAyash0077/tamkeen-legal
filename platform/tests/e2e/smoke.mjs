// Smoke test against a running production build (no database needed).
// Usage: BASE_URL=http://localhost:3100 node tests/e2e/smoke.mjs [screenshotDir]
import { createRequire } from "node:module";
// Uses the pre-installed Playwright (or a local one) through require resolution.
const { chromium } = createRequire(import.meta.url)("playwright");
import assert from "node:assert/strict";

const base = process.env.BASE_URL ?? "http://localhost:3100";
const shots = process.argv[2];
const browser = await chromium.launch();
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(["PASS", name]); } catch (e) { results.push(["FAIL", name, e.message]); }
};

const ctx = await browser.newContext();
const page = await ctx.newPage();

await check("الصفحات المحمية تحوّل إلى الدخول أو الإعداد", async () => {
  const r = await page.goto(base + "/admin/users");
  assert.match(new URL(page.url()).pathname, /^\/(login|setup)$/);
  assert.ok(r.ok());
});

await check("صفحة الدخول عربية واتجاهها RTL", async () => {
  await page.goto(base + "/login");
  assert.equal(await page.getAttribute("html", "dir"), "rtl");
  assert.equal(await page.getAttribute("html", "lang"), "ar");
  await page.getByRole("heading", { name: "تسجيل الدخول" }).waitFor();
  await page.getByText("الدخول بدعوة من مدير النظام فقط").waitFor();
});

await check("لا يوجد رابط تسجيل عام", async () => {
  await page.goto(base + "/login");
  assert.equal(await page.getByText(/إنشاء حساب|sign up|register/i).count(), 0);
});

await check("ترويسات الأمان موجودة", async () => {
  const r = await page.goto(base + "/login");
  const h = r.headers();
  assert.match(h["content-security-policy"], /frame-ancestors 'none'/);
  assert.match(h["strict-transport-security"], /max-age=63072000/);
  assert.equal(h["x-frame-options"], "DENY");
  assert.equal(h["x-content-type-options"], "nosniff");
  assert.equal(h["referrer-policy"], "no-referrer");
  assert.equal(h["x-powered-by"], undefined);
});

await check("ملف PWA متاح", async () => {
  const r = await page.goto(base + "/manifest.webmanifest");
  const m = await r.json();
  assert.equal(m.dir, "rtl");
  assert.equal(m.display, "standalone");
});

await check("لا تمرير أفقي على عرض الجوال", async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(base + "/login");
  const w = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(w <= 0, `overflow ${w}px`);
  if (shots) await p.screenshot({ path: `${shots}/login-mobile.png` });
  await p.close();
});

if (shots) {
  for (const scheme of ["light", "dark"]) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
    await p.goto(base + "/login");
    await p.screenshot({ path: `${shots}/login-${scheme}.png` });
    await p.close();
  }
}

await browser.close();
for (const r of results) console.log(r.join("  "));
process.exit(results.some((r) => r[0] === "FAIL") ? 1 : 0);
