import "dotenv/config";
import { db } from "../src/lib/db";

async function resetDatabase() {
  console.log("Resetting ZAMEENZONE PostgreSQL database...");
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  `;

  if (tables.length > 0) {
    const quoted = tables.map((t) => `"${t.tablename.replace(/"/g, "")}"`).join(", ");
    await db.$executeRawUnsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE;`);
  }
  console.log("Database reset complete (zero user or business data).");
}

resetDatabase()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Reset failed:", err);
    process.exit(1);
  });
