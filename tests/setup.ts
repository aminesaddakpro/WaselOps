/** Per-file bootstrap: points Prisma at the test database and sets deterministic secrets. */
import "dotenv/config";
import { TEST_DB_URL } from "./test-db";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.AUTH_SECRET ??= "test-secret-value-at-least-32-characters-long-xyz";
process.env.CREDENTIALS_ENCRYPTION_KEY ||= Buffer.from("b".repeat(32)).toString("base64");
