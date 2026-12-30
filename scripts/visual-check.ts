/**
 * Visual + functional smoke check against the running production server.
 * Not part of the test suite — a one-off verification script.
 */
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = "shots";

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });

  const visit = async (path: string, name: string, opts: { full?: boolean } = {}) => {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: opts.full ?? false });
    const title = await page.title();
    console.log(`  ${path} → ${title}`);
  };

  console.log("Public:");
  await visit("/", "home");
  await visit("/pricing", "pricing");
  await visit("/about", "about");
  await visit("/contact", "contact");
  await visit("/login", "login");
  await visit("/register", "register");
  await visit("/legal/terms", "terms");

  console.log("Login as Atlas Store owner:");
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", "owner1@atlasstore.example");
  await page.fill("#password", "WaselOps2026!");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/dashboard.png` });
  console.log("  logged in →", page.url());

  const authed: [string, string][] = [
    ["/dashboard", "dashboard"],
    ["/dashboard/orders", "orders"],
    ["/dashboard/confirmation", "confirmation"],
    ["/dashboard/delivery", "delivery"],
    ["/dashboard/customers", "customers"],
    ["/dashboard/products", "products"],
    ["/dashboard/finance", "finance"],
    ["/dashboard/finance/expenses", "expenses"],
    ["/dashboard/finance/reports", "reports"],
    ["/dashboard/team", "team"],
    ["/dashboard/billing", "billing"],
    ["/dashboard/settings", "settings"],
    ["/dashboard/settings/delivery", "settings-delivery"],
    ["/dashboard/notifications", "notifications"],
    ["/dashboard/support", "support"],
  ];
  console.log("App:");
  for (const [path, name] of authed) await visit(path, name);

  // Open the first order detail
  await page.goto(`${BASE}/dashboard/orders`, { waitUntil: "networkidle" });
  const firstOrder = page.locator('tbody a[href^="/dashboard/orders/"]').first();
  if (await firstOrder.count()) {
    await firstOrder.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/order-detail.png` });
    console.log("  order detail →", page.url());
  } else {
    console.log("  (no order rows found)");
  }

  // Admin
  await context.clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", "admin@waselops.example");
  await page.fill("#password", "WaselOps2026!");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard|admin/, { timeout: 30000 });
  console.log("Admin:");
  for (const [path, name] of [
    ["/admin", "admin"],
    ["/admin/businesses", "admin-businesses"],
    ["/admin/plans", "admin-plans"],
    ["/admin/users", "admin-users"],
    ["/admin/activity", "admin-activity"],
    ["/admin/support", "admin-support"],
  ] as [string, string][]) {
    await visit(path, name);
  }

  // Mobile check
  await context.clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.screenshot({ path: `${OUT}/home-mobile.png`, fullPage: false });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", "owner1@atlasstore.example");
  await page.fill("#password", "WaselOps2026!");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/dashboard-mobile.png` });

  console.log("\nErrors captured:", errors.length);
  for (const e of errors.slice(0, 15)) console.log("  -", e);

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
