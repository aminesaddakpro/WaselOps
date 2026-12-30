/**
 * Convert the local database to UTF-8 without losing anything.
 *
 * PostgreSQL cannot change the encoding of an existing database, so this builds a new one next to it:
 * same migrations, same rows, then the migrations still pending. Row counts are compared before the
 * swap. The original is kept, renamed to <name>_<encoding>_backup. Stop the app before running it.
 *
 *   npm run db:convert-utf8
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { ensureDatabase } from "./ensure-database";

const MIGRATIONS_TABLE = `CREATE TABLE "_prisma_migrations" (
  "id" VARCHAR(36) PRIMARY KEY NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "finished_at" TIMESTAMPTZ,
  "migration_name" VARCHAR(255) NOT NULL,
  "logs" TEXT,
  "rolled_back_at" TIMESTAMPTZ,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "applied_steps_count" INTEGER NOT NULL DEFAULT 0
)`;

const BATCH = 500;

function urlFor(base: string, database: string, prismaUrl = false): string {
  const url = new URL(base);
  url.pathname = `/${database}`;
  url.search = prismaUrl ? "?schema=public" : "";
  return url.toString();
}

async function connect(url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

async function main() {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL is not set.");
  const { hostname, pathname } = new URL(base);
  if (hostname !== "127.0.0.1" && hostname !== "localhost") throw new Error("This script only converts a local database.");
  const name = decodeURIComponent(pathname.slice(1));
  if (!/^\w+$/.test(name)) throw new Error(`Unsupported database name: ${name}`);

  const encoding = await ensureDatabase(urlFor(base, name));
  if (encoding === "UTF8") return console.log(`"${name}" is already in UTF-8. Nothing to do.`);

  const copy = `${name}_utf8_new`;
  const backup = `${name}_${encoding.toLowerCase()}_backup`;
  const admin = await connect(urlFor(base, "postgres"));
  const exists = async (db: string) => (await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [db])).rowCount !== 0;
  try {
    for (const db of [copy, backup]) {
      if (await exists(db)) throw new Error(`The database "${db}" already exists. Check it, then rename or remove it yourself.`);
    }
    const inUse = await admin.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1", [name]);
    if (inUse.rows[0].n > 0) throw new Error(`"${name}" is in use. Stop the app and Prisma Studio, then try again.`);

    await ensureDatabase(urlFor(base, copy));
    const source = await connect(urlFor(base, name));
    const target = await connect(urlFor(base, copy));
    try {
      // 1. The schema exactly as the original has it, so that pending migrations run on real rows.
      await target.query(MIGRATIONS_TABLE);
      const applied = await source.query<{ migration_name: string }>(
        `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`,
      );
      for (const { migration_name } of applied.rows) {
        const file = path.resolve("prisma/migrations", migration_name, "migration.sql");
        if (!existsSync(file)) throw new Error(`Migration not found in the project: ${migration_name}`);
        await target.query(readFileSync(file, "utf8"));
      }

      // 2. The rows. Foreign keys are not checked during the copy: the source already satisfies them.
      const tables = await source.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1");
      await target.query("SET session_replication_role = replica");
      for (const { tablename } of tables.rows) {
        const id = `"${tablename}"`;
        for (let offset = 0; ; offset += BATCH) {
          const rows = await source.query<{ data: string }>(
            `SELECT row_to_json(t)::text AS data FROM (SELECT * FROM ${id} ORDER BY 1 LIMIT ${BATCH} OFFSET ${offset}) t`,
          );
          if (rows.rows.length === 0) break;
          await target.query(`INSERT INTO ${id} SELECT * FROM json_populate_recordset(NULL::${id}, $1::json)`, [
            `[${rows.rows.map((r) => r.data).join(",")}]`,
          ]);
        }
        const count = async (c: Client) => (await c.query(`SELECT count(*)::int AS n FROM ${id}`)).rows[0].n as number;
        const [before, after] = [await count(source), await count(target)];
        if (before !== after) throw new Error(`${tablename}: ${before} rows expected, ${after} copied.`);
        console.log(`  ${tablename}: ${after}`);
      }
    } finally {
      await Promise.all([source.end(), target.end()]);
    }

    // 3. Migrations the original had not received yet.
    execFileSync(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: urlFor(base, copy, true) },
      stdio: "inherit",
    });

    // 4. Swap the names.
    await admin.query(`ALTER DATABASE "${name}" RENAME TO "${backup}"`);
    try {
      await admin.query(`ALTER DATABASE "${copy}" RENAME TO "${name}"`);
    } catch (error) {
      await admin.query(`ALTER DATABASE "${backup}" RENAME TO "${name}"`);
      throw error;
    }
    console.log(`\n"${name}" is now in UTF-8. The original is kept as "${backup}".`);
  } finally {
    await admin.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
