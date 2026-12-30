import { Client } from "pg";

/** Create the database named in `url` if it is missing, always in UTF-8. Returns its encoding. */
export async function ensureDatabase(url: string): Promise<string> {
  const target = new URL(url);
  const name = decodeURIComponent(target.pathname.slice(1));
  if (!/^\w+$/.test(name)) throw new Error(`Unsupported database name: ${name}`);
  target.pathname = "/postgres";
  target.search = "";

  const admin = new Client({ connectionString: target.toString() });
  await admin.connect();
  try {
    const find = () =>
      admin.query<{ encoding: string }>(
        "SELECT pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = $1",
        [name],
      );
    const existing = await find();
    if (existing.rows[0]) return existing.rows[0].encoding;
    await admin.query(`CREATE DATABASE "${name}" ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
    return (await find()).rows[0].encoding;
  } finally {
    await admin.end();
  }
}
