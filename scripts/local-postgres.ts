/**
 * Local development PostgreSQL.
 *
 * Starts an embedded PostgreSQL instance (no system install, no Docker required) on
 * 127.0.0.1:5433 with a persistent data directory at ./.pgdata, then keeps running.
 * Intended for local development and CI-style verification only. Production should use a
 * managed PostgreSQL instance via DATABASE_URL.
 *
 *   npm run db:local
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";
import { ensureDatabase } from "./ensure-database";

const dataDir = path.join(process.cwd(), ".pgdata");
const port = Number(process.env.LOCAL_PG_PORT ?? 5433);
const baseUrl = `postgresql://waselops:waselops@127.0.0.1:${port}`;

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "waselops",
    password: "waselops",
    port,
    persistent: true,
    // Without this, initdb follows the Windows locale (WIN1252) and Arabic text cannot be stored.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
  });

  if (!existsSync(dataDir)) await pg.initialise();
  await pg.start();
  const encoding = await ensureDatabase(`${baseUrl}/waselops`);

  console.log(`[db:local] PostgreSQL ready on 127.0.0.1:${port} (db=waselops user=waselops password=waselops)`);
  console.log(`[db:local] DATABASE_URL="${baseUrl}/waselops?schema=public"`);
  if (encoding !== "UTF8") {
    console.warn(
      `[db:local] WARNING: the "waselops" database is encoded in ${encoding}: Arabic names and some symbols cannot be saved.\n` +
        "[db:local] Convert it with: npm run db:convert-utf8",
    );
  }

  const shutdown = async () => {
    console.log("\n[db:local] stopping...");
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[db:local] failed:", err);
  process.exit(1);
});
