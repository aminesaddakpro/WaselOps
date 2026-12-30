import { defineConfig } from "@playwright/test";

const port = process.env.E2E_PORT ?? "3100";

/**
 * Run `npm run build` first: the tests drive the production build (see scripts/e2e-server.ts).
 * On Windows they use the installed Microsoft Edge; elsewhere run `npx playwright install chromium`.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  // One shared database: the tests run one after the other.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    channel: process.env.E2E_BROWSER ?? (process.platform === "win32" ? "msedge" : undefined),
    locale: "fr-FR",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npx tsx scripts/e2e-server.ts",
    url: `http://localhost:${port}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
