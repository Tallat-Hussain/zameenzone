import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { getEnv, resolveEmailProviderConfig } from "../src/lib/env";
import { ProductionEmailSender } from "../src/adapters/email/provider-email-sender";

function loadEnvFileIfPresent(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

type Status = "PASS" | "WARN" | "FAIL";

interface CheckItem {
  name: string;
  status: Status;
  detail: string;
  fix?: string;
}

function parseArgs(argv: string[]) {
  let targetEnv = (process.env.NODE_ENV || "development").toLowerCase();
  let sendTestTo: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg.startsWith("--env=")) {
      targetEnv = arg.slice(6).trim().toLowerCase();
    } else if (arg === "--env" && argv[i + 1]) {
      targetEnv = argv[++i]!.trim().toLowerCase();
    } else if (arg.startsWith("--send-test=")) {
      sendTestTo = arg.slice(12).trim();
    } else if (arg === "--send-test" && argv[i + 1]) {
      sendTestTo = argv[++i]!.trim();
    }
  }

  return { targetEnv, sendTestTo };
}

function parseEnvExampleKeys(filePath: string): string[] {
  if (!fs.existsSync(filePath)) return [];
  const keys: string[] = [];
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) keys.push(trimmed.slice(0, eq).trim());
  }
  return keys;
}

function isPlaceholder(val: string): boolean {
  const lower = val.toLowerCase();
  return (
    !val.trim() ||
    lower.includes("change-me") ||
    lower.includes("replace-with") ||
    lower.startsWith("dev-") ||
    /^0+$/.test(val.trim())
  );
}

async function main() {
  loadEnvFileIfPresent(path.resolve(process.cwd(), ".env"));
  const { targetEnv, sendTestTo } = parseArgs(process.argv.slice(2));
  const isStrict = targetEnv === "production" || targetEnv === "preview";

  const results: CheckItem[] = [];
  const add = (item: CheckItem) => results.push(item);

  console.log(`\nZAMEENZONE System Doctor (target environment: ${targetEnv})\n${"=".repeat(64)}`);

  // 1. Compare environment against .env.example keys
  const exampleKeys = parseEnvExampleKeys(path.resolve(process.cwd(), ".env.example"));
  const unsetExampleKeys = exampleKeys.filter((k) => process.env[k] === undefined);
  add({
    name: ".env.example schema coverage",
    status: unsetExampleKeys.length === 0 ? "PASS" : "WARN",
    detail:
      unsetExampleKeys.length === 0
        ? `All ${exampleKeys.length} keys from .env.example are present in process.env`
        : `${exampleKeys.length - unsetExampleKeys.length}/${exampleKeys.length} keys defined (unset: ${unsetExampleKeys.join(", ")})`,
    fix:
      unsetExampleKeys.length > 0
        ? "Ensure required runtime variables from .env.example are configured for your target environment."
        : undefined,
  });

  // 2. Parse app env
  let env;
  try {
    env = getEnv();
  } catch (err) {
    add({
      name: "Core environment schema",
      status: "FAIL",
      detail: err instanceof Error ? err.message : String(err),
      fix: "Copy .env.example to .env and fill all required secrets and database URLs.",
    });
    printAndExit(results);
    return;
  }

  // 3. APP_SURFACE & URLs
  const surfaceOk = env.APP_SURFACE === "public" || env.APP_SURFACE === "admin";
  add({
    name: "APP_SURFACE",
    status: surfaceOk ? "PASS" : "FAIL",
    detail: `APP_SURFACE=${env.APP_SURFACE}`,
  });

  const urlChecks: Array<[string, string]> = [
    ["PUBLIC_APP_URL", env.PUBLIC_APP_URL],
    ["ADMIN_APP_URL", env.ADMIN_APP_URL],
    ["NEXT_PUBLIC_APP_URL", env.NEXT_PUBLIC_APP_URL],
  ];
  for (const [label, val] of urlChecks) {
    let validUrl = false;
    let isHttps = false;
    let isLocal = true;
    try {
      const u = new URL(val);
      validUrl = true;
      isHttps = u.protocol === "https:";
      isLocal = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    } catch {
      validUrl = false;
    }

    if (!validUrl) {
      add({ name: label, status: "FAIL", detail: `Invalid URL (${val})`, fix: `Set ${label} to a valid URL.` });
    } else if (isStrict && (!isHttps || isLocal)) {
      add({
        name: label,
        status: "WARN",
        detail: `${val} (non-HTTPS or localhost in ${targetEnv})`,
        fix: `Set ${label} to your deployed https:// domain in Vercel environment variables.`,
      });
    } else {
      add({ name: label, status: "PASS", detail: val });
    }
  }

  // 4. Secrets length & non-placeholder checks (never print secret values!)
  const secretChecks: Array<{ name: string; value: string; minLen: number; requiredInStrict: boolean }> = [
    { name: "APP_SECRET", value: process.env.APP_SECRET || "", minLen: 32, requiredInStrict: true },
    { name: "ADMIN_SESSION_SECRET", value: process.env.ADMIN_SESSION_SECRET || "", minLen: 32, requiredInStrict: true },
    { name: "PAYMENT_WEBHOOK_SECRET", value: process.env.PAYMENT_WEBHOOK_SECRET || "", minLen: 16, requiredInStrict: true },
    { name: "JOBS_API_SECRET", value: process.env.JOBS_API_SECRET || "", minLen: 12, requiredInStrict: true },
    { name: "CRON_SECRET", value: process.env.CRON_SECRET || "", minLen: 16, requiredInStrict: env.APP_SURFACE === "public" },
  ];

  for (const sc of secretChecks) {
    if (!sc.value) {
      add({
        name: sc.name,
        status: isStrict && sc.requiredInStrict ? "FAIL" : "WARN",
        detail: "Not set",
        fix: `Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
      });
    } else if (sc.value.length < sc.minLen || (isStrict && isPlaceholder(sc.value))) {
      add({
        name: sc.name,
        status: isStrict ? "FAIL" : "WARN",
        detail: `Set (length=${sc.value.length}, placeholder/too short for ${targetEnv})`,
        fix: `Replace ${sc.name} with a unique >= ${sc.minLen}-char random secret.`,
      });
    } else {
      add({ name: sc.name, status: "PASS", detail: `Set (length=${sc.value.length})` });
    }
  }

  if (
    process.env.APP_SECRET &&
    process.env.ADMIN_SESSION_SECRET &&
    process.env.APP_SECRET === process.env.ADMIN_SESSION_SECRET
  ) {
    add({
      name: "Distinct APP_SECRET vs ADMIN_SESSION_SECRET",
      status: isStrict ? "FAIL" : "WARN",
      detail: "APP_SECRET and ADMIN_SESSION_SECRET are identical",
      fix: "Use two independent random 64-char hex secrets so public and admin cookies use separate keys.",
    });
  } else {
    add({
      name: "Distinct APP_SECRET vs ADMIN_SESSION_SECRET",
      status: "PASS",
      detail: "Public and admin session secrets are independent",
    });
  }

  const encKey = process.env.ENCRYPTION_KEY || "";
  if (!/^[0-9a-fA-F]{64}$/.test(encKey) || (isStrict && isPlaceholder(encKey))) {
    add({
      name: "ENCRYPTION_KEY",
      status: isStrict ? "FAIL" : "WARN",
      detail: encKey ? `length=${encKey.length} (placeholder or invalid hex)` : "Not set",
      fix: `Generate exact 64-char hex key: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
    });
  } else {
    add({ name: "ENCRYPTION_KEY", status: "PASS", detail: "Valid 64-char hex AES-256-GCM key" });
  }

  // 5. Database connectivity, Neon pooled vs DIRECT_URL, migrations, reference data
  const dbUrl = process.env.DATABASE_URL || env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL || env.DIRECT_URL;
  if (!/^postgres(ql)?:\/\//i.test(dbUrl)) {
    add({
      name: "DATABASE_URL",
      status: "FAIL",
      detail: "Must be a PostgreSQL connection URL (postgresql://...)",
      fix: "Set DATABASE_URL to your Neon pooled PostgreSQL URL (or local PostgreSQL 16+).",
    });
  } else {
    add({
      name: "DATABASE_URL",
      status: "PASS",
      detail: `PostgreSQL URL configured (${new URL(dbUrl).hostname}:${new URL(dbUrl).port || "5432"})`,
    });
  }

  if (!directUrl || !/^postgres(ql)?:\/\//i.test(directUrl)) {
    add({
      name: "DIRECT_URL",
      status: isStrict ? "FAIL" : "WARN",
      detail: "DIRECT_URL is not set to a PostgreSQL URL",
      fix: "Set DIRECT_URL to your unpooled Neon direct URL for prisma migrate deploy.",
    });
  } else if (dbUrl.includes("-pooler") && directUrl === dbUrl) {
    add({
      name: "DIRECT_URL",
      status: "WARN",
      detail: "DIRECT_URL matches pooled -pooler DATABASE_URL; migrations should use the unpooled Neon host.",
      fix: "Copy Neon's Direct Connection string (without -pooler) into DIRECT_URL.",
    });
  } else {
    add({
      name: "DIRECT_URL",
      status: "PASS",
      detail: `Direct URL configured (${new URL(directUrl).hostname})`,
    });
  }

  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  try {
    const start = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    add({ name: "Database connectivity", status: "PASS", detail: `Connected (${Date.now() - start} ms)` });

    // Check migrations
    const migrationsDir = path.resolve(process.cwd(), "prisma/migrations");
    const diskMigrations = fs.existsSync(migrationsDir)
      ? fs
          .readdirSync(migrationsDir, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .sort()
      : [];

    try {
      const applied = await prisma.$queryRaw<
        Array<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>
      >`SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"`;
      const finishedSet = new Set(
        applied.filter((m) => m.finished_at && !m.rolled_back_at).map((m) => m.migration_name),
      );
      const pending = diskMigrations.filter((m) => !finishedSet.has(m));
      const failed = applied.filter((m) => !m.finished_at && !m.rolled_back_at).map((m) => m.migration_name);

      if (failed.length > 0 || pending.length > 0) {
        add({
          name: "Prisma migrations",
          status: "FAIL",
          detail: `Pending: [${pending.join(", ")}] Failed: [${failed.join(", ")}]`,
          fix: "Run: npm run db:deploy",
        });
      } else {
        add({
          name: "Prisma migrations",
          status: "PASS",
          detail: `${diskMigrations.length}/${diskMigrations.length} migrations applied`,
        });
      }
    } catch {
      add({
        name: "Prisma migrations",
        status: "FAIL",
        detail: "_prisma_migrations table missing",
        fix: "Run: npm run db:deploy",
      });
    }

    // Check reference data
    try {
      const [locs, tax, plans, flags, tpl] = await Promise.all([
        prisma.locationNode.count(),
        prisma.propertyTaxonomy.count(),
        prisma.packagePlan.count(),
        prisma.featureFlag.count(),
        prisma.notificationTemplate.count(),
      ]);
      const refOk = locs >= 15 && tax >= 10 && plans >= 4 && flags >= 5 && tpl >= 4;
      add({
        name: "Reference seed data",
        status: refOk ? "PASS" : "FAIL",
        detail: `locations=${locs}, taxonomy=${tax}, plans=${plans}, flags=${flags}, templates=${tpl}`,
        fix: refOk ? undefined : "Run: npm run db:seed:reference",
      });

      const activeAdmins = await prisma.userRole.count({
        where: { role: "ADMIN", isActive: true, user: { deletedAt: null, status: "ACTIVE" } },
      });
      add({
        name: "Super Admin bootstrap",
        status: activeAdmins > 0 ? "PASS" : "WARN",
        detail:
          activeAdmins > 0
            ? `${activeAdmins} active Super Admin account(s)`
            : "No Super Admin account exists yet",
        fix:
          activeAdmins > 0
            ? undefined
            : 'Set BOOTSTRAP_ADMIN_EMAIL="you@domain.com" and run: npm run admin:bootstrap',
      });
    } catch (err) {
      add({
        name: "Reference seed data",
        status: "FAIL",
        detail: err instanceof Error ? err.message : "Could not query reference tables",
        fix: "Run: npm run db:deploy && npm run db:seed:reference",
      });
    }
  } catch (err) {
    add({
      name: "Database connectivity",
      status: "FAIL",
      detail: err instanceof Error ? err.message : "Database connection failed",
      fix: "Verify DATABASE_URL/DIRECT_URL credentials, SSL mode, and that PostgreSQL is running.",
    });
  } finally {
    await prisma.$disconnect().catch(() => {});
  }

  // 6. Email provider check
  const emailCfg = resolveEmailProviderConfig(env);
  if (!emailCfg.ok) {
    add({
      name: "Email provider",
      status: "FAIL",
      detail: emailCfg.message,
      fix: "Set EMAIL_PROVIDER=resend + RESEND_API_KEY + verified EMAIL_FROM, or EMAIL_PROVIDER=smtp + SMTP_HOST/PORT/USER/PASS + EMAIL_FROM.",
    });
  } else if (emailCfg.mode === "outbox") {
    add({
      name: "Email provider",
      status: isStrict ? "FAIL" : "WARN",
      detail: "Using local dev outbox (no real external email provider configured)",
      fix: "Configure EMAIL_PROVIDER=smtp (Mailpit/Brevo/Gmail) or EMAIL_PROVIDER=resend for real email delivery.",
    });
  } else if (emailCfg.mode === "resend") {
    add({
      name: "Email provider (Resend)",
      status: emailCfg.isOnboardingSender ? "WARN" : "PASS",
      detail: emailCfg.isOnboardingSender
        ? `Configured with ${emailCfg.from} — onboarding@resend.dev ONLY delivers to your Resend account owner email!`
        : `Configured with sender ${emailCfg.from}`,
      fix: emailCfg.isOnboardingSender
        ? "Verify your domain in Resend and set EMAIL_FROM to an address on that domain before inviting real users."
        : undefined,
    });
  } else {
    add({
      name: "Email provider (SMTP)",
      status: "PASS",
      detail: `Configured (${emailCfg.host}:${emailCfg.port}, secure=${emailCfg.secure}, from=${emailCfg.from})`,
    });
  }

  // Optional real test email send
  if (sendTestTo) {
    try {
      const sender = new ProductionEmailSender();
      const res = await sender.send({
        to: sendTestTo,
        subject: "ZAMEENZONE Doctor Test Email",
        text: `This is a live test email from npm run doctor (${targetEnv}) at ${new Date().toISOString()}.`,
        meta: { purpose: "DOCTOR_TEST" },
      });
      add({
        name: `Test email delivery (${sendTestTo})`,
        status: "PASS",
        detail: `Accepted by provider (messageId=${res.messageId})`,
      });
    } catch (err) {
      add({
        name: `Test email delivery (${sendTestTo})`,
        status: "FAIL",
        detail: err instanceof Error ? err.message : String(err),
        fix: "Check EMAIL_PROVIDER, API key/SMTP credentials, and EMAIL_FROM sender verification.",
      });
    }
  }

  // 7. Storage
  const hasS3 = Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY);
  const hasBlob = Boolean(env.BLOB_READ_WRITE_TOKEN);
  if (hasS3) {
    add({ name: "Object storage", status: "PASS", detail: `S3/R2 configured (bucket=${env.S3_BUCKET})` });
  } else if (hasBlob) {
    add({ name: "Object storage", status: "PASS", detail: "Vercel Blob configured" });
  } else {
    add({
      name: "Object storage",
      status: isStrict ? "FAIL" : "WARN",
      detail: "No cloud object storage configured (using local disk fallback in development)",
      fix: "Configure Cloudflare R2/S3 (S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) or BLOB_READ_WRITE_TOKEN.",
    });
  }

  // 8. Redis
  const hasRedis = Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN);
  add({
    name: "Rate limiting (Upstash Redis)",
    status: hasRedis ? "PASS" : "WARN",
    detail: hasRedis
      ? "Upstash Redis REST configured"
      : "Upstash Redis unset (falling back to PostgreSQL RateLimitBucket table)",
    fix: hasRedis ? undefined : "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for edge-fast rate limiting.",
  });

  printAndExit(results);
}

function printAndExit(results: CheckItem[]) {
  let failCount = 0;
  let warnCount = 0;
  for (const r of results) {
    if (r.status === "FAIL") failCount++;
    if (r.status === "WARN") warnCount++;
    console.log(`[${r.status}] ${r.name}: ${r.detail}`);
    if (r.fix) {
      console.log(`       Fix: ${r.fix}`);
    }
  }
  console.log(`${"=".repeat(64)}`);
  console.log(`Summary: ${results.length - failCount - warnCount} PASS, ${warnCount} WARN, ${failCount} FAIL\n`);
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Doctor crashed:", err);
  process.exit(1);
});
