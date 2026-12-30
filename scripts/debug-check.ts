import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(`[${new URL(page.url()).pathname}] ${e.message.slice(0, 160)}`));

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", "owner1@atlasstore.example");
  await page.fill("#password", "WaselOps2026!");
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  await page.waitForTimeout(1500);

  const paths = [
    "/dashboard",
    "/dashboard/orders",
    "/dashboard/confirmation",
    "/dashboard/delivery",
    "/dashboard/customers",
    "/dashboard/products",
    "/dashboard/finance",
    "/dashboard/finance/expenses",
    "/dashboard/finance/reports",
    "/dashboard/team",
    "/dashboard/billing",
    "/dashboard/settings",
    "/dashboard/settings/delivery",
    "/dashboard/notifications",
    "/dashboard/support",
  ];
  for (const p of paths) {
    await page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
  }

  console.log("HYDRATION ERRORS BY PAGE:");
  console.log(errs.length ? errs.join("\n") : "  none");

  // Order row inspection
  await page.goto(`${BASE}/dashboard/orders`, { waitUntil: "networkidle" });
  const links = await page.locator('a[href*="/dashboard/orders/"]').evaluateAll((els) =>
    els.slice(0, 12).map((e) => (e as HTMLAnchorElement).getAttribute("href")),
  );
  console.log("\nORDER LINKS:", JSON.stringify(links));
  const rowCount = await page.locator("tbody tr").count();
  console.log("ROWS:", rowCount);

  await browser.close();
}

main();
