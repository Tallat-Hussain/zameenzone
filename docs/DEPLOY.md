# ZAMEENZONE Deployment Guide (Step-by-Step)

ZAMEENZONE runs from **one GitHub repository** deployed as **two separate Vercel projects**:
1. **Public Marketplace (`zameenzone-public`)** — `APP_SURFACE="public"` on your main domain (for example `https://zameenzone.pk`). Returns `404` on `/en/admin`, `/en/admin/login`, `/en/admin/status`, `/en/portal/admin`, and `/api/admin/v1/*`, and has zero links to admin routes.
2. **Staff & Admin Plane (`zameenzone-admin`)** — `APP_SURFACE="admin"` on a separate project/domain (for example `https://admin.zameenzone.pk` or its own `*.vercel.app` URL). Visiting `/` redirects to **`/en/admin/login`**, returns `404` on public marketplace routes (`/en`, `/en/buy`, `/api/v1/*`), and enforces `zz_admin_session`, mandatory TOTP MFA, step-up MFA, and `X-Admin-CSRF: 1`.

Follow the steps below **in order**.

---

## Step 1: Create Your PostgreSQL Database (Neon)

1. Sign in to [Neon](https://neon.tech) and create a new **PostgreSQL 16+** project (choose the region closest to your users / Vercel region, e.g. Singapore or Frankfurt).
2. Open **Connection Details** in Neon and copy **two** URLs:
   - **Pooled connection string** (contains `-pooler` in the hostname and `?sslmode=require`) -> this goes into **`DATABASE_URL`**.
   - **Direct connection string** (unpooled, does **not** contain `-pooler`) -> this goes into **`DIRECT_URL`** (required for `prisma migrate deploy`).
3. Never use `DATABASE_URL_TEST` against your production database (`tests/helpers/test-db.ts` refuses any DB name that does not contain `"test"`).

---

## Step 2: Set Up Real Email Delivery (`EMAIL_PROVIDER`)

ZAMEENZONE **never silently fakes emails in production**. If email delivery is unconfigured or rejected by your mail provider, sign-up rolls back the unverified account and shows an error instead of trapping the user on the OTP screen.

Choose **one** of these two options:

### Option A: Resend (`EMAIL_PROVIDER="resend"`) — Recommended
1. Create an account at [Resend](https://resend.com) and create an **API Key** -> **`RESEND_API_KEY`**.
2. **Important Resend Rule:**
   - If you use Resend's sandbox sender `EMAIL_FROM="ZAMEENZONE <onboarding@resend.dev>"`, **Resend ONLY delivers emails to your own Resend account owner email address**. Any other user signing up will fail delivery!
   - To send OTPs and invitations to real users, add and verify your own domain in **Resend -> Domains** (add the DNS SPF/DKIM records), then set `EMAIL_FROM="ZAMEENZONE <no-reply@yourdomain.com>"`.

### Option B: Generic SMTP (`EMAIL_PROVIDER="smtp"`) — Stopgap / Brevo / Gmail
If you do not have a verified domain yet, you can use any SMTP relay (for example **Brevo SMTP**, **Gmail with a 16-character App Password**, or **Mailtrap**):
- **`EMAIL_PROVIDER`** = `"smtp"`
- **`SMTP_HOST`** = e.g. `smtp-relay.brevo.com` or `smtp.gmail.com`
- **`SMTP_PORT`** = `"587"` (`"465"` if `SMTP_SECURE="true"`)
- **`SMTP_SECURE`** = `"false"` for STARTTLS on port `587` (`"true"` for SMTPS on port `465`)
- **`SMTP_USER`** = your SMTP username / Gmail address
- **`SMTP_PASS`** = your SMTP password / Gmail App Password
- **`EMAIL_FROM`** = must match a sender address authorized by that SMTP account (e.g. `"ZAMEENZONE <youraddress@gmail.com>"`)

### Local Development & CI (Mailpit)
For local testing and GitHub Actions CI, `docker-compose.yml` includes **Mailpit** (`SMTP` on `127.0.0.1:1025`, Web UI & REST API on `http://127.0.0.1:8025`) so real SMTP emails are captured locally without spamming real inboxes.

---

## Step 3: Set Up Object Storage

Production file uploads fail closed (`503 STORAGE_NOT_CONFIGURED`) if no cloud storage is configured.

- **Option A — Cloudflare R2 (Recommended, supports private verification docs & bank receipts):**
  1. Create two R2 buckets: `zameenzone-public` (attach a public custom domain/CDN URL for listing photos) and `zameenzone-private` (private only, no public access).
  2. Configure R2 CORS to allow `PUT`, `GET`, `HEAD` from both your Public URL and Admin URL.
  3. Create an R2 API token and record `S3_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_REGION=auto`, `S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`.
- **Option B — Vercel Blob (Fastest Setup):**
  1. In Vercel -> **Storage** -> create a **Blob Store** and attach it to **both** Vercel projects.
  2. Vercel automatically injects **`BLOB_READ_WRITE_TOKEN`**.

---

## Step 4: Set Up Upstash Redis (Recommended)

1. Create a Redis database in [Upstash](https://upstash.com) (or via Vercel Marketplace).
2. Copy **`UPSTASH_REDIS_REST_URL`** and **`UPSTASH_REDIS_REST_TOKEN`**.
3. If omitted, ZAMEENZONE automatically falls back to PostgreSQL (`RateLimitBucket` table), which works out of the box without Redis.

---

## Step 5: Generate Secrets & Create Two Vercel Projects

Generate **6 distinct random secrets** in Windows PowerShell (run this 6 times so every secret is unique):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Keep them ready for:
1. `APP_SECRET` (64 hex chars)
2. `ADMIN_SESSION_SECRET` (64 hex chars — **must be different from `APP_SECRET`**)
3. `ENCRYPTION_KEY` (exact 64 hex chars — **must be identical across Public and Admin projects** so both can encrypt/decrypt TOTP & PII)
4. `PAYMENT_WEBHOOK_SECRET` (64 hex chars)
5. `JOBS_API_SECRET` (64 hex chars)
6. `CRON_SECRET` (64 hex chars)

Now in Vercel:
1. **Create Project 1 (`zameenzone-public`)** connected to this GitHub repository (`production-ready` for preview/staging or `main` for production).
   - **Framework Preset:** Next.js
   - **Node.js Version:** `22.x` (pinned automatically via `.nvmrc` and `package.json` `engines`)
   - **Build Command:** `npm run build` (runs `prisma generate && next build`, backed by `postinstall: prisma generate`; requires zero DB/secrets at build time)
2. **Create Project 2 (`zameenzone-admin`)** connected to the **same** GitHub repository and branch, with the exact same Node.js `22.x` and `npm run build` settings, **except `APP_SURFACE="admin"`**.

---

## Step 6: Full Environment Variable Matrix

> **Build-Time vs Runtime:** `npm run build` succeeds with **zero secrets and zero database connectivity** (`NEXT_PHASE=phase-production-build`). Only `NEXT_PUBLIC_APP_URL` is inlined into client bundles at build time. Add all runtime variables to **both Preview and Production** (unless you use separate Neon preview branches for Preview).

### Project 1: `zameenzone-public`

| Variable | Environments | Phase | Value / Notes |
| --- | --- | --- | --- |
| `APP_SURFACE` | Preview, Production | Runtime | `public` |
| `NEXT_PUBLIC_APP_URL` | Preview, Production | Build + Runtime | Public URL (e.g. `https://zameenzone.pk` or preview URL) |
| `PUBLIC_APP_URL` | Preview, Production | Runtime | Same public URL |
| `ADMIN_APP_URL` | Preview, Production | Runtime | URL of your Admin Vercel project (e.g. `https://admin.zameenzone.pk`) |
| `DATABASE_URL` | Preview, Production | Runtime | Neon **pooled** URL (`-pooler` + `?sslmode=require`) |
| `DIRECT_URL` | Preview, Production | Migrations | Neon **direct** URL (no `-pooler`) |
| `APP_SECRET` | Preview, Production | Runtime | Random 64-hex secret #1 |
| `ADMIN_SESSION_SECRET` | Preview, Production | Runtime | Random 64-hex secret #2 (distinct from `APP_SECRET`) |
| `ENCRYPTION_KEY` | Preview, Production | Runtime | Random 64-hex secret #3 (shared with Admin project) |
| `PAYMENT_WEBHOOK_SECRET` | Preview, Production | Runtime | Random 64-hex secret #4 |
| `JOBS_API_SECRET` | Preview, Production | Runtime | Random 64-hex secret #5 |
| `CRON_SECRET` | Preview, Production | Runtime | Random 64-hex secret #6 (Vercel Cron auth) |
| `ENABLE_DEV_OUTBOX` | Preview, Production | Runtime | `false` |
| `DEV_SKIP_STAFF_MFA` | Preview, Production | Runtime | `false` |
| `EMAIL_PROVIDER` | Preview, Production | Runtime | `resend` or `smtp` |
| `EMAIL_FROM` | Preview, Production | Runtime | Verified sender (e.g. `ZAMEENZONE <no-reply@yourdomain.com>`) |
| `RESEND_API_KEY` | Preview, Production | Runtime | Required if `EMAIL_PROVIDER=resend` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Preview, Production | Runtime | Required if `EMAIL_PROVIDER=smtp` |
| `BLOB_READ_WRITE_TOKEN` (or `S3_*`) | Preview, Production | Runtime | Vercel Blob token or R2/S3 credentials |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Preview, Production | Runtime | Optional (falls back to PostgreSQL rate limits) |
| `GEMINI_API_KEY` | Preview, Production | Runtime | Optional (app uses deterministic fallback if unset) |

### Project 2: `zameenzone-admin`

| Variable | Environments | Phase | Value / Notes |
| --- | --- | --- | --- |
| `APP_SURFACE` | Preview, Production | Runtime | **`admin`** |
| `NEXT_PUBLIC_APP_URL` | Preview, Production | Build + Runtime | Admin URL (e.g. `https://admin.zameenzone.pk`) |
| `PUBLIC_APP_URL` | Preview, Production | Runtime | Public URL (e.g. `https://zameenzone.pk`) |
| `ADMIN_APP_URL` | Preview, Production | Runtime | Same Admin URL (used in staff invite & bootstrap emails) |
| `DATABASE_URL` | Preview, Production | Runtime | Same Neon **pooled** URL |
| `DIRECT_URL` | Preview, Production | Migrations | Same Neon **direct** URL |
| `APP_SECRET` | Preview, Production | Runtime | Same secret #1 |
| `ADMIN_SESSION_SECRET` | Preview, Production | Runtime | Same secret #2 (distinct from `APP_SECRET`) |
| `ENCRYPTION_KEY` | Preview, Production | Runtime | **Exact same** secret #3 as Public project |
| `PAYMENT_WEBHOOK_SECRET` | Preview, Production | Runtime | Same secret #4 |
| `JOBS_API_SECRET` | Preview, Production | Runtime | Same secret #5 |
| `CRON_SECRET` | Preview, Production | Runtime | Same secret #6 (optional on Admin) |
| `ENABLE_DEV_OUTBOX` | Preview, Production | Runtime | `false` |
| `DEV_SKIP_STAFF_MFA` | Preview, Production | Runtime | `false` |
| `EMAIL_PROVIDER` | Preview, Production | Runtime | `resend` or `smtp` (used for staff invitations!) |
| `EMAIL_FROM` | Preview, Production | Runtime | Verified sender |
| `RESEND_API_KEY` or `SMTP_*` | Preview, Production | Runtime | Matching your chosen `EMAIL_PROVIDER` |
| `BLOB_READ_WRITE_TOKEN` (or `S3_*`) | Preview, Production | Runtime | Same storage config (reads private verification/bank receipts) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Preview, Production | Runtime | Optional (recommended) |

---

## Step 7: Run Migrations, Seed Reference Data & Doctor (Windows PowerShell)

Run these commands once from your local `d:\zameenzone` folder against your hosted Neon database:

```powershell
# 1. Set your hosted Neon URLs and email config in this PowerShell session
$env:DATABASE_URL="postgresql://USER:PASS@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require"
$env:DIRECT_URL="postgresql://USER:PASS@ep-xxxx.REGION.aws.neon.tech/neondb?sslmode=require"
$env:NODE_ENV="production"
$env:APP_SURFACE="public"
$env:PUBLIC_APP_URL="https://YOUR_PUBLIC_URL"
$env:ADMIN_APP_URL="https://YOUR_ADMIN_URL"
$env:NEXT_PUBLIC_APP_URL="https://YOUR_PUBLIC_URL"
$env:APP_SECRET="<your-secret-1>"
$env:ADMIN_SESSION_SECRET="<your-secret-2>"
$env:ENCRYPTION_KEY="<your-secret-3>"
$env:PAYMENT_WEBHOOK_SECRET="<your-secret-4>"
$env:JOBS_API_SECRET="<your-secret-5>"
$env:CRON_SECRET="<your-secret-6>"
$env:EMAIL_PROVIDER="resend"   # or "smtp"
$env:EMAIL_FROM="ZAMEENZONE <no-reply@yourdomain.com>"
$env:RESEND_API_KEY="re_xxxx" # or SMTP_HOST/PORT/USER/PASS
$env:BLOB_READ_WRITE_TOKEN="vercel_blob_rw_xxxx"

# 2. Apply all PostgreSQL migrations (schema + FTS + pg_trgm + partial indexes)
npm run db:deploy

# 3. Seed idempotent reference data only (zero demo users or fake listings)
npm run db:seed:reference

# 4. Run doctor and send a real test email to your own inbox
npm run doctor -- --env=production --send-test your-email@example.com
```

Wait until `npm run doctor` finishes with **`0 FAIL`**.

---

## Step 8: Bootstrap the First Super Admin

With the same PowerShell environment loaded:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL="your-admin@example.com"
npm run admin:bootstrap
```

What happens:
1. Creates the Super Admin user in PostgreSQL (refuses to run if an active Super Admin already exists).
2. Sends the one-time **set-password** link by email **and** prints it to your PowerShell terminal.
3. Open that link (`https://<YOUR_ADMIN_URL>/en/set-password?token=...`), set your password, and **scan the TOTP QR code** in Google Authenticator / 1Password / Authy to complete mandatory MFA enrollment.
4. From then on, sign in at **`/en/admin/login`** (visiting `/` on the Admin project redirects to `/en/admin/login`). View non-secret infrastructure health anytime at **`/en/admin/status`**.
5. To add team members (`VERIFIER`, `FINANCE`, `SUPPORT`, `CMS_EDITOR`, etc.), open `/en/admin` -> **USERS** -> **Invite Staff Member**. They will receive a one-time setup email and must enroll TOTP MFA on first sign-in.

---

## Step 9: Verify Live Deployments

### Option A: Automated Playwright Smoke Suite
If Vercel Preview Protection is enabled on your preview URLs, generate a Protection Bypass secret in Vercel (**Project Settings -> Deployment Protection -> Protection Bypass for Automation**):

```powershell
$env:BASE_URL="https://YOUR_PUBLIC_URL"
$env:ADMIN_BASE_URL="https://YOUR_ADMIN_URL"
$env:VERCEL_AUTOMATION_BYPASS_SECRET="<your-vercel-bypass-secret>" # omit if public
npm run test:e2e:deploy
```

### Option B: CLI Smoke Script
```powershell
npm run smoke -- https://YOUR_PUBLIC_URL --prod
npm run smoke -- https://YOUR_ADMIN_URL --surface=admin --prod
```

---

## Step 10: CI & Regression Guardrails

- **Node `22.x`** is pinned in `.nvmrc`, `package.json` (`engines.node`), `.github/workflows/ci.yml`, and `Dockerfile`.
- **`.gitignore`** patterns are root-anchored (`/storage/`, `/.next/`, `/node_modules/`, etc.) so source directories like `src/adapters/storage/` are never ignored.
- **GitHub Actions (`.github/workflows/ci.yml`)** runs on `ubuntu-latest` (case-sensitive Linux) with:
  1. `empty-env-build`: installs with `npm ci`, verifies `npm run build` succeeds with an empty environment (zero secrets, no DB), and fails if `git status` shows untracked files.
  2. `quality-security-and-e2e`: spins up PostgreSQL 16 + Mailpit SMTP service containers, runs `db:deploy`, `db:seed:reference`, `doctor`, `typecheck`, `lint`, Vitest (`test`), `build`, Playwright E2E (`test:e2e`, including real SMTP OTP sign-up via Mailpit), CycloneDX SBOM, `npm audit`, and Gitleaks.

---

## Troubleshooting

### 1. "No OTP email arrives" (or sign-up shows an error)
- Check Vercel **Runtime Logs** for `email.resend.rejected`, `email.smtp.failed`, or `email.provider.unconfigured`.
- If using **Resend** with `onboarding@resend.dev`, Resend blocks delivery to every address except your own Resend account email. Verify a custom domain in Resend and update `EMAIL_FROM`, or temporarily switch to `EMAIL_PROVIDER="smtp"` (Brevo / Gmail App Password).
- Run `npm run doctor -- --env=production --send-test your-email@example.com` locally to test your exact credentials.

### 2. "Database errors" (`P1001`, missing tables, or `searchVector` errors)
- Confirm **`DATABASE_URL`** is the Neon **pooled** URL (`-pooler`) with `?sslmode=require`, and **`DIRECT_URL`** is the **unpooled** URL.
- Run `npm run db:deploy` and `npm run db:seed:reference` from PowerShell using your production URLs.
- Run `npm run doctor -- --env=production` to confirm `2/2` migrations are applied and reference tables are populated.

### 3. "Build fails" on Vercel or CI
- Verify all imports under `src/` are tracked by Git (`git ls-files`) and match exact filename casing (Linux is case-sensitive).
- Confirm `NODE_ENV` or `NEXT_PHASE=phase-production-build` never throws in module top-level code (`getEnv()` and `db` are lazy).
- Run `npm run build` locally with no `.env` to confirm zero build-time secret/DB dependencies.

### 4. "Admin returns 404"
- That is **intentional** on the Public Vercel project (`APP_SURFACE="public"`).
- To access `/en/admin/login`, deploy the second Vercel project (`zameenzone-admin`) with **`APP_SURFACE="admin"`** and visit **`https://<your-admin-domain>/en/admin/login`** (or `/` on that domain, which redirects to `/en/admin/login`).

---

## Rollback Procedure
1. **Application rollback:** Promote the previous green deployment in the Vercel Dashboard for both `zameenzone-public` and `zameenzone-admin` (`Deployments -> Instant Rollback`).
2. **Database safety:** Migrations in `prisma/migrations/` are additive-first. If needed, restore from your Neon branch snapshot / point-in-time recovery (`PITR`) before re-promoting.
