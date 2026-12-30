/**
 * Runs once before the suite: creates the isolated test database and applies the real migrations,
 * so a missing or broken migration fails the tests.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { ensureDatabase } from "../scripts/ensure-database";
import { TEST_DB_URL } from "./test-db";

export default async function globalSetup() {
  await ensureDatabase(TEST_DB_URL);
  execFileSync(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: "pipe",
  });
}
