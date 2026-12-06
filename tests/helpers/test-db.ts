import { db } from "@/lib/db";
import { resetEnvCacheForTest } from "@/lib/env";

export function assertSafeTestDatabaseUrl(): string {
  const testUrl = process.env.DATABASE_URL_TEST?.trim();
  if (!testUrl) {
    throw new Error(
      "REFUSED TO RUN TESTS: DATABASE_URL_TEST is required and must point to a throwaway test Postgres database.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(testUrl);
  } catch {
    throw new Error(`REFUSED TO RUN TESTS: DATABASE_URL_TEST is not a valid URL.`);
  }

  if (!["postgresql:", "postgres:"].includes(parsed.protocol)) {
    throw new Error(`REFUSED TO RUN TESTS: DATABASE_URL_TEST must be a PostgreSQL URL.`);
  }

  const dbName = parsed.pathname.replace(/^\/+/, "").toLowerCase();
  if (!dbName || !dbName.includes("test")) {
    throw new Error(
      `REFUSED TO RUN TESTS: Database name "${dbName}" in DATABASE_URL_TEST must clearly contain "test" to prevent accidental data loss.`,
    );
  }

  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
  resetEnvCacheForTest();
  return testUrl;
}

export async function resetTestDatabase(): Promise<void> {
  assertSafeTestDatabaseUrl();
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  `;

  if (tables.length === 0) return;

  const quoted = tables.map((t) => `"${t.tablename.replace(/"/g, "")}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
}
