import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/** The seed documents its own demo password; reading it here keeps a single source. */
const PASSWORD =
  process.env.SEED_PASSWORD ?? fs.readFileSync("prisma/seed.ts", "utf8").match(/SEED_PASSWORD \?\? "([^"]+)"/)![1];

const OWNER = "owner1@atlasstore.example";
const AGENT = "agent1@atlasstore.example";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(/\/dashboard/);
}

/** Collects everything the browser complains about, so a page cannot be "fine" while it throws. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`${page.url()} ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`${page.url()} ${m.text()}`);
  });
  return problems;
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const DASHBOARD = [
  "", "/orders", "/orders/new", "/orders/import", "/confirmation", "/delivery", "/customers", "/products",
  "/finance", "/finance/cod", "/finance/expenses", "/finance/reports", "/team", "/billing", "/settings",
  "/settings/delivery", "/notifications", "/support", "/profile",
].map((p) => `/dashboard${p}`);

test("every dashboard page renders on a phone, without errors or sideways scroll", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, OWNER);
  for (const path of DASHBOARD) {
    await page.goto(path);
    await expect(page.locator("h1"), path).toBeVisible();
    expect(await overflow(page), `${path} overflows`).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});

test("public pages render without errors or sideways scroll", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/", "/pricing", "/about", "/contact", "/login", "/register", "/legal/privacy"]) {
    await page.goto(path);
    await expect(page.locator("h1").first(), path).toBeVisible();
    expect(await overflow(page), `${path} overflows`).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});

test("an order goes from creation to confirmation, in Arabic too", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/dashboard/orders/new");
  await page.fill("#customerName", "فاطمة الزهراء");
  await page.fill("#customerPhone", "0655443322");
  await page.fill("#city", "Rabat");
  await page.fill("#address", "حي الرياض");
  await page.locator('[id^="product-"]').fill("Article test");
  await page.locator('[id^="price-"]').fill("250");
  await page.fill("#shippingFee", "30");
  await page.getByRole("button", { name: "Créer la commande" }).click();

  await page.waitForURL(/\/dashboard\/orders\/c\w+$/);
  await expect(page.getByText("فاطمة الزهراء").first()).toBeVisible();
  await expect(page.getByText(/280\s?DH/).first()).toBeVisible();

  await page.getByRole("button", { name: "Confirmée", exact: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("button", { name: "Prête à expédier" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Prête à expédier" })).toBeVisible();
});

test("a carrier payout settles the selected order", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/dashboard/finance/cod");
  const boxes = page.getByRole("checkbox", { name: /^Sélectionner WS-/ });
  await expect(boxes.first()).toBeVisible();
  const before = await boxes.count();
  const name = (await boxes.first().getAttribute("aria-label"))!;
  await boxes.first().click();
  await page.getByRole("button", { name: /^Enregistrer .*DH$/ }).click();
  await page.fill("#remittanceRef", "E2E-1");
  await page.getByRole("dialog").locator("button[type=submit]").click();
  await expect(page.getByText(/E2E-1/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name })).toHaveCount(0);
  expect(await boxes.count()).toBe(before - 1);
});

test("a confirmation agent sees neither finances nor team", async ({ page }) => {
  await login(page, AGENT);
  await expect(page.getByRole("link", { name: "Finances" })).toHaveCount(0);
  for (const path of ["/dashboard/finance", "/dashboard/finance/cod", "/dashboard/team", "/dashboard/billing"]) {
    await page.goto(path);
    await expect(page.locator("h1"), path).toHaveText("Accès réservé");
  }
});

test("search opens from the keyboard and finds an order; the theme choice survives a reload", async ({ page }) => {
  await login(page, OWNER);
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder(/Commande, téléphone/).fill("WS-2026-00010");
  await page.getByRole("dialog").getByText("WS-2026-00010").first().click();
  await page.waitForURL(/\/dashboard\/orders\/c\w+$/);

  await page.getByRole("button", { name: "Menu du compte" }).click();
  await page.getByRole("menuitem", { name: "Thème sombre" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("a new seller can register and finish onboarding", async ({ page }) => {
  await page.goto("/register");
  await page.fill("#name", "Test E2E");
  await page.fill("#businessName", "Boutique E2E");
  await page.fill("#email", "e2e@boutique.example");
  await page.fill("#phone", "0612121212");
  await page.fill("#city", "Agadir");
  await page.fill("#password", "Parcours-2026");
  await page.check('input[name="acceptTerms"]');
  await page.click("button[type=submit]");
  await page.waitForURL(/\/onboarding/);
  for (let step = 1; step < 6; step++) {
    await expect(page.getByText(`Étape ${step} sur 6`)).toBeVisible();
    if (step === 2) await page.getByText("Vente sur Instagram").click();
    if (step === 3) await page.getByText("100 – 500 commandes").click();
    await page.getByRole("button", { name: "Continuer" }).click();
  }
  await page.getByRole("button", { name: /Terminer/ }).click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.locator("h1")).toContainText("Test");
});

test("the row actions of the orders table stay on screen at every width", async ({ page }) => {
  await login(page, OWNER);
  for (const width of [390, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/dashboard/orders");
    const box = await page.locator("tbody tr").first().locator("td").last().getByRole("button").boundingBox();
    expect(box!.x + box!.width, `at ${width}px`).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/orders-${width}.png` });
  }
});