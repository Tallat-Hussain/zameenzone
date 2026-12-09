import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const dbUrl = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
if (!dbUrl || !/^postgres(ql)?:\/\//i.test(dbUrl)) {
  console.error("DIRECT_URL or DATABASE_URL (PostgreSQL) is required to run database backup.");
  process.exit(1);
}

// Strip Prisma-specific ?schema=... parameter so libpq/pg_dump accepts the URI
const parsed = new URL(dbUrl);
parsed.searchParams.delete("schema");

const backupDir = path.resolve("storage/backups");
fs.mkdirSync(backupDir, { recursive: true });

const ts = new Date().toISOString().replace(/[:.]/g, "-");
const dest = path.join(backupDir, `zameenzone-backup-${ts}.sql`);

execFileSync("pg_dump", ["--no-owner", "--no-privileges", "-f", dest, parsed.toString()], {
  stdio: "inherit",
});

const hash = crypto.createHash("sha256").update(fs.readFileSync(dest)).digest("hex");
fs.writeFileSync(`${dest}.sha256`, `${hash}  ${path.basename(dest)}\n`);
console.log(`PostgreSQL backup created: ${dest} (sha256: ${hash})`);
