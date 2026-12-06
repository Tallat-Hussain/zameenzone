# ZAMEENZONE — Pakistan Real Estate Marketplace & Property Management Platform

ZAMEENZONE is a full-stack Pakistan real estate marketplace and property management web platform built with **Next.js 15 (App Router)**, **TypeScript (strict)**, **Tailwind CSS**, **PostgreSQL** via **Prisma** (pooled `DATABASE_URL` + `DIRECT_URL` migrations, `tsvector` + `pg_trgm` search), **next-intl** (English & Urdu RTL), **MapLibre GL JS**, **Recharts**, **Turf.js** (with SQL bounding-box prefiltering), **bcryptjs**, **otplib**, **sharp**, **Vitest**, and **Playwright**.

> **Benchmark & Disclaimer**: Zameen.com is referenced strictly as a functional benchmark. Property ads, maps, verification badges, AI estimates, and tax presets are informational only and do not certify legal title or investment returns.

---

## Quick Start (PostgreSQL)

```bash
cp .env.example .env
# Configure DATABASE_URL, DIRECT_URL, DATABASE_URL_TEST, secrets, email provider, and BOOTSTRAP_ADMIN_EMAIL
npm install
npm run db:migrate
npm run seed          # Upserts reference & system data ONLY (no demo users or fake listings)
npm run admin:bootstrap
npm run dev
```

Open [http://localhost:3000/en](http://localhost:3000/en) (English) or [http://localhost:3000/ur](http://localhost:3000/ur) (Urdu RTL).

- **Two-Surface Deployment (`APP_SURFACE`)**:
  - `APP_SURFACE=public` serves the public marketplace, user dashboard, and `/api/v1/*`.
  - `APP_SURFACE=admin` serves the isolated admin/staff surface and `/api/admin/v1/*`.
- **OpenAPI 3.1 Docs**: `/api/docs`

---

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest suite against `DATABASE_URL_TEST` |
| `npm run test:e2e` | Run Playwright E2E crawler and golden-path tests |
| `npm run db:migrate` | Apply Prisma PostgreSQL migrations (`prisma migrate deploy`) |
| `npm run seed` | Upsert reference data (geography, taxonomy, packages, config, feature flags, draft legal pages & FAQs, notification templates) |
| `npm run admin:bootstrap` | One-time bootstrap of the first Super Admin from `BOOTSTRAP_ADMIN_EMAIL` (sends set-password email, enforces MFA enrollment) |
| `npm run reset` | Wipe database cleanly before re-seeding reference data |
| `npm run jobs` | Execute one background job tick |
| `npm run smoke -- <url>` | Run post-deploy smoke checks |
| `npm run sbom` | Generate CycloneDX 1.5 SBOM (`docs/sbom.cdx.json`) |

---

## Architecture & Production Adapters

- **Domain Modules**: `src/modules/{auth,users,organizations,listings,search,gis,engagement,crm,projects,verification,billing,ai,analytics,tenancy,cms,support,admin}/`
- **Authorization**: `src/lib/authz.ts` (`can(user, action, resource)`) combining RBAC, ABAC, staff MFA enforcement, and organization isolation.
- **State Machines**: `src/lib/state-machines/{listing,verification,lead}.ts` matching SRS Appendix A.
- **Tamper-Resistant Audit Log**: `src/lib/audit.ts` (`writeAuditLog`, `verifyAuditChain`) using PostgreSQL advisory lock serialization, SHA-256 hash chaining, and field redaction.
- **Ports & Adapters (`src/adapters/`)**:
  1. `EmailSender`: Resend (`RESEND_API_KEY`) or SMTP (`SMTP_HOST`), failing closed in production if unconfigured; local dev outbox only when `NODE_ENV=development` and `ENABLE_DEV_OUTBOX=true`.
  2. `SmsSender`: Controlled by `sms_otp_enabled` feature flag; email verification is required until a live SMS gateway is configured.
  3. `FileStorage`: S3/Cloudflare R2 or Vercel Blob with presigned/direct uploads, server-side magic-byte validation, `sharp` image processing, and access-checked signed URLs for private evidence.
  4. `SearchEngine`: `PostgresSearchEngine` (`tsvector` + GIN + `pg_trgm` + Urdu/Roman Urdu synonyms + `LocationNode` hierarchy).
  5. `GeoRepository`: `@turf/turf` paired with SQL bounding-box prefiltering.
  6. `PaymentGateway`: Labeled sandbox gateway behind `payments_live` feature flag + manual bank-transfer receipt upload and Finance verification.
  7. `AiProvider`: Deterministic rule-based fallback with optional `GEMINI_API_KEY` enhancement.
