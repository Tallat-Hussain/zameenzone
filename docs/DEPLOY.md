# ZAMEENZONE Production Deployment Guide

ZAMEENZONE deploys from **one GitHub repository** into **two separated Vercel projects**:
1. **Public Marketplace (`zameenzone-public`)** — `APP_SURFACE="public"` on the apex/www domain (e.g. `https://zameenzone.pk`). Returns `404` on `/admin` and `/api/admin/v1/*`.
2. **Staff & Admin Plane (`zameenzone-admin`)** — `APP_SURFACE="admin"` on an isolated admin subdomain (e.g. `https://admin.zameenzone.pk`). Returns `404` on public marketplace routes and `/api/v1/*`, enforces `zz_admin_session`, TOTP MFA + step-up verification, and `X-Admin-CSRF: 1`.

---

## 1. Infrastructure Prerequisites

### A. PostgreSQL (Neon or Supabase)
1. Provision a PostgreSQL 16+ database (e.g. **Neon** with connection pooling enabled, or **Supabase** Supavisor transaction + direct session URLs).
2. Copy two connection strings:
   - `DATABASE_URL`: Pooled runtime URL (for Neon: `-pooler` host with `?sslmode=require&pgbouncer=true`; for Supabase: port `6543`).
   - `DIRECT_URL`: Unpooled direct connection URL for `prisma migrate deploy` (Neon non-pooler host; Supabase port `5432`).
3. Enable **Neon Vercel Integration** (or Supabase Preview branching) if you want automatic preview-database branches per Pull Request, and create a separate `DATABASE_URL_TEST` database only in CI/staging — never point tests at production (`tests/helpers/test-db.ts` enforces `"test"` in DB name and refuses non-test URLs).

### B. Object Storage (Cloudflare R2 or Vercel Blob)
Production fails closed (`STORAGE_NOT_CONFIGURED`) if neither S3/R2 nor Vercel Blob is configured.
- **Recommended: Cloudflare R2 (supports separate private bucket & short-lived presigned URLs)**
  1. Create two R2 buckets: `zameenzone-public` (attach public custom domain `https://cdn.zameenzone.pk` for listing media) and `zameenzone-private` (private only, no public access — stores CNIC/Fard verification documents and bank transfer receipts).
  2. Configure CORS on `zameenzone-public` and `zameenzone-private` allowing `PUT`, `GET`, `HEAD` from `PUBLIC_APP_URL` and `ADMIN_APP_URL` for direct browser presigned uploads (`/api/v1/media/presign` -> PUT -> `/api/v1/media/finalize`).
  3. Set `S3_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_REGION=auto`, `S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`.
- **Alternative: Vercel Blob**
  - Attach Vercel Blob Store to both projects (`BLOB_READ_WRITE_TOKEN`).

### C. Transactional Email (Resend or SMTP)
Production fails closed if no provider is configured (dev outbox is disabled outside `NODE_ENV=development && ENABLE_DEV_OUTBOX=true`).
- **Resend (recommended)**: Verify domain SPF/DKIM/DMARC, set `RESEND_API_KEY` and `EMAIL_FROM="ZAMEENZONE <no-reply@zameenzone.pk>"`.
- **SMTP fallback**: Set `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`.

### D. Distributed Rate Limiting (Upstash Redis)
Create an Upstash Redis REST database and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on both Vercel projects (falls back automatically to PostgreSQL `RateLimitBucket` if unset).

---

## 2. Environment Variables Matrix (Build-Time vs Runtime-Only)

**Build-Time Guarantee:** `npm run build` (`prisma generate && next build`) requires **zero secrets and zero database connectivity** (`NEXT_PHASE=phase-production-build` skips strict validation, `db` instantiates lazily on first runtime query, and all API routes and dynamic pages export `dynamic = "force-dynamic"`). All sensitive variables below are **Runtime-Only** unless explicitly marked for client bundle inlining (`NEXT_PUBLIC_*`).

Generate independent 32-byte secrets for each secret variable (`openssl rand -hex 32`):

### Project 1: Public Marketplace (`zameenzone-public`)

| Variable | Phase | Required | Example / Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Build + Runtime | Yes | `https://zameenzone.pk` (inlined in metadata/robots/sitemap) |
| `APP_SURFACE` | Runtime (optional at build, defaults `public`) | Yes | `public` |
| `DATABASE_URL` | Runtime Only | Yes | Pooled PostgreSQL URL |
| `DIRECT_URL` | Migrations Only | Yes (for `prisma migrate deploy`) | Direct unpooled PostgreSQL URL |
| `PUBLIC_APP_URL` | Runtime Only | Yes | `https://zameenzone.pk` |
| `ADMIN_APP_URL` | Runtime Only | Yes | `https://admin.zameenzone.pk` |
| `APP_SECRET` | Runtime Only | Yes | `<64-hex>` |
| `ADMIN_SESSION_SECRET` | Runtime Only | Yes | `<distinct-64-hex>` (must differ from `APP_SECRET`) |
| `ENCRYPTION_KEY` | Runtime Only | Yes | Exact 64-char hex AES-256-GCM key |
| `PAYMENT_WEBHOOK_SECRET` | Runtime Only | Yes | `<64-hex>` |
| `JOBS_API_SECRET` | Runtime Only | Yes | `<64-hex>` |
| `CRON_SECRET` | Runtime Only | Yes | Bearer secret sent by Vercel Cron to `/api/cron/tick` |
| `ENABLE_DEV_OUTBOX` | Runtime Only | No | `false` (always disabled when `NODE_ENV=production`) |
| `RESEND_API_KEY` / `SMTP_*` | Runtime Only | Yes (one email provider) | Required in prod for OTPs & password resets |
| `EMAIL_FROM` | Runtime Only | Yes | `ZAMEENZONE <no-reply@zameenzone.pk>` |
| `S3_*` or `BLOB_READ_WRITE_TOKEN` | Runtime Only | Yes (one storage provider) | Object storage (`S3_PUBLIC_BASE_URL` for public media) |
| `UPSTASH_REDIS_REST_*` | Runtime Only | Recommended | Distributed rate limiting (falls back to Postgres bucket) |
| `GEMINI_API_KEY` | Runtime Only | Optional | Optional NL search/description enhancement |

### Project 2: Staff & Admin Plane (`zameenzone-admin`)

| Variable | Phase | Required | Example / Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Build + Runtime | Yes | `https://admin.zameenzone.pk` |
| `APP_SURFACE` | Runtime Only (defaults `public` if unset) | Yes | **`admin`** |
| `DATABASE_URL` | Runtime Only | Yes | Same pooled PostgreSQL URL as Public |
| `DIRECT_URL` | Migrations Only | Optional (if migrations run from Public/CI) | Direct PostgreSQL URL |
| `PUBLIC_APP_URL` | Runtime Only | Yes | `https://zameenzone.pk` |
| `ADMIN_APP_URL` | Runtime Only | Yes | `https://admin.zameenzone.pk` (links in staff invites) |
| `APP_SECRET` | Runtime Only | Yes | `<64-hex>` |
| `ADMIN_SESSION_SECRET` | Runtime Only | Yes | `<distinct-64-hex>` (signs `zz_admin_session`) |
| `ENCRYPTION_KEY` | Runtime Only | Yes | Same 64-char hex key as Public (shared encrypted PII/TOTP) |
| `PAYMENT_WEBHOOK_SECRET` | Runtime Only | Yes | `<64-hex>` |
| `JOBS_API_SECRET` | Runtime Only | Yes | `<64-hex>` |
| `CRON_SECRET` | Runtime Only | Optional | Not needed unless admin cron runs separately |
| `ENABLE_DEV_OUTBOX` | Runtime Only | No | `false` |
| `RESEND_API_KEY` / `SMTP_*` | Runtime Only | Yes (one email provider) | Sends staff invitation & set-password emails |
| `EMAIL_FROM` | Runtime Only | Yes | `ZAMEENZONE <no-reply@zameenzone.pk>` |
| `S3_*` or `BLOB_READ_WRITE_TOKEN` | Runtime Only | Yes (one storage provider) | Reads private verification docs & bank receipts (`S3_PRIVATE_BUCKET`) |
| `UPSTASH_REDIS_REST_*` | Runtime Only | Recommended | Admin strict rate limiting & lockout |
| `BOOTSTRAP_ADMIN_EMAIL` | CLI Only | One-time | Only set when running `npm run admin:bootstrap` |

---

## 3. Initial Database Migration, Reference Seed & Super Admin Bootstrap

Run from a CI runner or local operator terminal connected to your production `DATABASE_URL` & `DIRECT_URL` (never seed demo users or sample listings):

```bash
# 1. Apply schema + PostgreSQL FTS/pg_trgm/partial unique indexes
npx prisma migrate deploy

# 2. Upsert idempotent system & reference data only
npm run seed

# 3. Bootstrap the first Super Admin (fails if an active ADMIN already exists)
BOOTSTRAP_ADMIN_EMAIL="founder@zameenzone.pk" npm run admin:bootstrap
```

The bootstrap command sends a single-use **set-password** link (`24h` TTL) to `BOOTSTRAP_ADMIN_EMAIL`. On first sign-in at `https://admin.zameenzone.pk/en/admin/login`, the Super Admin is forced to enroll TOTP MFA before accessing admin controls. Additional staff officers (`VERIFIER`, `FINANCE`, `SUPPORT`, `CMS_EDITOR`, `COMPLIANCE`, `AUDITOR`, `ADMIN`) are invited through `/admin` with dual-admin approval where required.

---

## 4. Vercel Build, Runtime Pinning & Cron Configuration

1. **Node.js Version Pinning**: Node `22.x` is pinned consistently across `.nvmrc` (`22`), `package.json` (`"engines": { "node": "22.x" }`), `.github/workflows/ci.yml` (`node-version: "22"`), and `Dockerfile` (`node:22-alpine`).
2. **Git Tracking & Case-Sensitivity Guardrails**:
   - `.gitignore` patterns are anchored to the repository root (`/storage/`, `/node_modules/`, `/.next/`, etc.) so source directories such as `src/adapters/storage/` are never ignored.
   - CI runs on `ubuntu-latest` (case-sensitive filesystem, matching Vercel Linux builders), validates `npm run build` with an empty environment (`empty-env-build`), and fails if `git status` reports any untracked files after `npm ci` and `npm run build`.
3. In Vercel Project Settings (**both** `zameenzone-public` and `zameenzone-admin`):
   - **Build Command**: `npm run build` (runs `prisma generate && next build`, backed by `postinstall: prisma generate`). If you prefer running migrations automatically on deploy from the Public project: `npx prisma migrate deploy && npm run build`.
   - **Node.js Version**: `22.x`.
   - Connect GitHub branch `main` (or `production-ready` for staging/PR previews).
4. **`vercel.json`** schedules `GET /api/cron/tick` daily at `02:00 UTC` (Vercel Hobby plan limit). On Vercel Pro, edit `schedule` to `"*/15 * * * *"` if finer cadence is desired.
   - Core correctness (listing expiry, unit reservation timeout, subscription entitlement expiry) is also enforced at query time, so delayed cron ticks never expose expired listings or stale reservations.

---

## 5. Verification & Rollback Checklist

After deploying both projects:

```bash
# Verify Public deployment (health, SSR, stylesheet, search, admin 404 isolation, dev/outbox 404)
npm run smoke -- https://zameenzone.pk --prod

# Verify Admin deployment (health, admin login, public API 404 isolation)
npm run smoke -- https://admin.zameenzone.pk --surface=admin --prod
```

### Rollback Procedure
1. **Application rollback**: Promote the previous green Vercel deployment in the Vercel Dashboard for both `zameenzone-public` and `zameenzone-admin` (`Deployments -> Instant Rollback`).
2. **Database safety**: All migrations in `prisma/migrations/` are additive-first. If an emergency rollback is needed before code stabilizes, restore from your Neon branch snapshot or Supabase point-in-time recovery (`PITR`) to the pre-migration timestamp, then re-promote the prior deployment.
