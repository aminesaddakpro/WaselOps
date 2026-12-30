/** Never the development database: integration tests create and delete rows freely. */
export const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://waselops:waselops@127.0.0.1:5433/waselops_test_utf8?schema=public";
