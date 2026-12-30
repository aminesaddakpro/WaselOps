/**
 * Server used by the browser tests: the production build, on its own port, with its own database that
 * is rebuilt from the seed at every run. The development database is never touched.
 */
import "dotenv/config";
import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { Client } from "pg";
import { ensureDatabase } from "./ensure-database";

const NAME = "waselops_e2e";
const url = `postgresql://waselops:waselops@127.0.0.1:5433/${NAME}?schema=public`;
const port = process.env.E2E_PORT ?? "3100";
const env = { ...process.env, DATABASE_URL: url, NEXT_PUBLIC_APP_URL: `http://localhost:${port}` };
const run = (script: string, ...args: string[]) =>
  execFileSync(process.execPath, [path.resolve(script), ...args], { env, stdio: "inherit" });

async function main() {
  const admin = new Client({ connectionString: "postgresql://waselops:waselops@127.0.0.1:5433/postgres" });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${NAME}" WITH (FORCE)`);
  await admin.end();
  await ensureDatabase(url);
  run("node_modules/prisma/build/index.js", "migrate", "deploy");
  run("node_modules/tsx/dist/cli.mjs", "prisma/seed.ts");

  const server = spawn(process.execPath, [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", port], { env, stdio: "inherit" });
  server.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
