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

## 2. Environment Variables Matrix

Generate independent 32-byte secrets for each secret variable (`openssl rand -hex 32`):

| Variable | Public Project | Admin Project | Notes |
| --- | --- | --- | --- |
| `APP_SURFACE` | `public` | `admin` | Edge-safe surface isolation in `src/middleware.ts` |
| `DATABASE_URL` | Yes | Yes | Pooled PostgreSQL URL |
| `DIRECT_URL` | Yes | Yes | Direct PostgreSQL URL (migrations) |
| `PUBLIC_APP_URL` | `https://zameenzone.pk` | `https://zameenzone.pk` | Public canonical origin |
| `ADMIN_APP_URL` | `https://admin.zameenzone.pk` | `https://admin.zameenzone.pk` | Admin canonical origin (links in staff invites) |
| `NEXT_PUBLIC_APP_URL` | `https://zameenzone.pk` | `https://admin.zameenzone.pk` | Client canonical origin |
| `APP_SECRET` | `<64-hex>` | `<64-hex>` | Shared or public session signing secret |
| `ADMIN_SESSION_SECRET` | `<distinct-64-hex>` | `<distinct-64-hex>` | **Must differ** from `APP_SECRET`; signs `zz_admin_session` |
| `ENCRYPTION_KEY` | `<64-hex>` | `<64-hex>` | Exact 64-char hex AES-256-GCM key for CNIC/TOTP |
| `PAYMENT_WEBHOOK_SECRET` | `<64-hex>` | `<64-hex>` | HMAC payment webhook verification |
| `JOBS_API_SECRET` | `<64-hex>` | `<64-hex>` | Internal jobs trigger |
| `CRON_SECRET` | `<64-hex>` | Optional | Bearer secret sent automatically by Vercel Cron |
| `ENABLE_DEV_OUTBOX` | `false` | `false` | Never enable in production |
| `RESEND_API_KEY` / `SMTP_*` | Yes | Yes | Required for OTPs, invitations, password resets |
| `EMAIL_FROM` | Yes | Yes | Verified sender address |
| `S3_*` or `BLOB_READ_WRITE_TOKEN` | Yes | Yes | Object storage for uploads & private evidence |
| `UPSTASH_REDIS_REST_*` | Yes | Yes | Distributed rate limit & brute-force lockout |
| `GEMINI_API_KEY` | Optional | Optional | Optional NL search/description enhancement |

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

## 4. Vercel Build & Cron Configuration

1. In Vercel Project Settings (**both** `zameenzone-public` and `zameenzone-admin`):
   - **Build Command**: `npx prisma generate && npm run build` (or run `prisma migrate deploy && npx prisma generate && npm run build` on the Public project only so migrations run once per release).
   - **Node.js Version**: `22.x`.
   - Connect GitHub branch `main` (or `production-ready` for staging).
2. **`vercel.json`** schedules `GET /api/cron/tick` daily at `02:00 UTC` (Vercel Hobby plan limit). On Vercel Pro, edit `schedule` to `"*/15 * * * *"` if finer cadence is desired.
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
