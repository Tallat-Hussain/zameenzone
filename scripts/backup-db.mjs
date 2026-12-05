import fs from "fs";
import path from "path";
import crypto from "crypto";

const dbFile = path.resolve("prisma/dev.db");
const backupDir = path.resolve("storage/backups");
fs.mkdirSync(backupDir, { recursive: true });

if (!fs.existsSync(dbFile)) {
  console.error("Database file not found at prisma/dev.db");
  process.exit(1);
}

const ts = new Date().toISOString().replace(/[:.]/g, "-");
const dest = path.join(backupDir, `zameenzone-backup-${ts}.db`);
fs.copyFileSync(dbFile, dest);
const hash = crypto.createHash("sha256").update(fs.readFileSync(dest)).digest("hex");
fs.writeFileSync(`${dest}.sha256`, `${hash}  ${path.basename(dest)}\n`);
console.log(`Backup created: ${dest} (sha256: ${hash})`);
