# ZAMEENZONE — Live System & Codebase Audit (PostgreSQL + Real Email Verification)

**Updated Audit Date:** 2026-12-09  
**Branch:** `production-ready`  
**Target Audited:** PostgreSQL 18 (`zameenzone_dev` / `zameenzone_test` with `pg_trgm`, `tsvector`, partial unique indexes), Mailpit real SMTP (`127.0.0.1:1025` / `8025`), dual-surface Next.js 15 production builds (`APP_SURFACE=public` on `:3000` and `APP_SURFACE=admin` on `:3001`), Vitest (54 tests across 16 files), Playwright E2E + deployment smoke suites.

> **Truth Policy:** Every status below reflects direct execution observed on the current PostgreSQL + Mailpit setup in this session. Payment gateways remain intentionally in **labeled sandbox mode** (`payments_live=false`) alongside real manual bank-transfer receipt verification.

---

## 1. Build, Test & Infrastructure Verification

| Check | Result | Observed Evidence |
| --- | --- | --- |
| `npm run typecheck` | **PASS** | `tsc --noEmit` exited `0`. |
| `npm run lint` | **PASS** | `eslint .` exited `0` (0 errors, 8 existing warnings). |
| `npm run build` (Empty Env) | **PASS** | Clean-clone `npm ci` + `npm run build` with `NODE_ENV=production` and zero secrets/`DATABASE_URL` exited `0` with zero untracked files. |
| `npm run db:deploy` & `npm run db:seed:reference` | **PASS** | Applied 2 PostgreSQL migrations (`20261206000001_init_postgres`, `20261206000002_pg_fts_trgm_partial_indexes`) and seeded reference-only rows (`locations=44`, `taxonomy=33`, `plans=4`, `flags=7`, `templates=4`, `users=0`, `listings=0`). |
| `npm run doctor -- --send-test ...` | **PASS** | Verified env, DB latency (`80 ms`), migrations (`2/2`), reference data, and real SMTP delivery into Mailpit (`18 PASS, 4 WARN, 0 FAIL`). |
| `npm run test` (Vitest) | **PASS** | `16` test files, `54` tests passed against isolated `zameenzone_test` PostgreSQL DB. |
| `npm run test:e2e` (Playwright) | **PASS** | Visited all 26 public routes in `en` and `ur` (RTL) plus `390x844` mobile, golden-path listing/moderation/search/offer, role portals, and real SMTP sign-up -> Mailpit OTP -> verify -> login -> listing draft. `0` console errors, `0` page errors, `0` horizontal overflow. |
| `npm run test:e2e:deploy` | **PASS** | `3/3` smoke tests passed against live `:3000` (`public`) and `:3001` (`admin`) servers with Mailpit. |

---

## 2. Module-by-Module Audit (PostgreSQL + Live Surfaces)

### 2.1 Public Marketplace & Homepage (`/en`, `/ur`)
- **Status:** **PASS**
- **Evidence:** Zero demo data or hardcoded credentials; renders live counts (`0` listings empty state when unpopulated); mobile `390x844` overflow `false`; `/ur` sets `dir="rtl"`.

### 2.2 Search & Filters (`/en/buy`, `/en/rent`, `/api/v1/search`)
- **Status:** **PASS**
- **Evidence:** `PostgresSearchEngine` uses PostgreSQL `tsvector` + `pg_trgm` `word_similarity` + triggers + LocationNode hierarchy resolution. `SearchResultsView` syncs all filters (keyword/NL, all 18 seeded cities, locality/phase/block, category, subtype, PKR/Lakh/Crore prices, area + unit conversion, bedrooms/bathrooms `N+`, furnishing, posted-within, condition, poster, amenities `AND`/`OR`, sort, verified-only) into URL query params, resets `page=1` on filter changes, and persists across reload (`tests/unit/phase-e-filters.test.ts` + Playwright E2E).

### 2.3 Authentication, Fail-Loudly Email, OTP, MFA & Outbox
- **Status:** **PASS**
- **Evidence:**
  - `ProductionEmailSender` supports `EMAIL_PROVIDER=resend|smtp` with `EMAIL_FROM` validation and structured server error logging (`providerErrorCode`, status, no secrets).
  - `registerUser` rolls back user & org on email dispatch failure (preventing `EMAIL_EXISTS` lockout); `issueOtpChallenge` enforces 60s cooldown, 15m expiry, 5-attempt limit, invalidates prior OTPs, and marks failed dispatches unusable; `loginUser` blocks unverified email (`403 EMAIL_NOT_VERIFIED`); `/api/v1/auth/resend-otp` + UI cooldown added; distributed rate limits back all auth endpoints.
  - Real SMTP sign-up -> Mailpit OTP -> verify -> login verified in Playwright.
  - `/api/v1/dev/outbox` and `/[locale]/dev/outbox` return `404` when `NODE_ENV=production`.

### 2.4 Customer Dashboard & Account Management (`/en/dashboard`)
- **Status:** **PASS**
- **Evidence:** Profile editing, password change, QR-code TOTP MFA setup/disable, session management, messages, visits, offers, and privacy export/delete verified (`tests/unit/verification-privacy-audit.test.ts` + E2E).

### 2.5 Listing Creation, Detail, Brochure & Compare (`/en/listings/new`, `/en/listings/[id]`, `/en/compare`)
- **Status:** **PASS**
- **Evidence:** Draft creation, submission, independent moderation, and compare empty state (no random fallback when `?ids=` omitted) verified. Media uses `CloudFileStorage` (S3/R2 presigned or Vercel Blob in prod; fails closed `503 STORAGE_NOT_CONFIGURED` if unconfigured in production).

### 2.6 GIS Plot Finder & Societies (`/en/plot-finder`, `/en/societies`, `/en/portal/society`)
- **Status:** **PASS**
- **Evidence:** MapLibre GL renders with 0 console errors; Turf spatial queries, society creation, and GeoJSON/KML import verified (`tests/unit/phase-e-modules.test.ts`).

### 2.7 Developer Projects & Reservations (`/en/projects`, `/en/portal/developer`)
- **Status:** **PASS**
- **Evidence:** PostgreSQL partial unique index `UnitReservation_one_active_per_unit` + `FOR UPDATE` row locking prevents concurrent double reservation (`tests/unit/reservation-concurrency.test.ts`); query-time expiry enforced.

### 2.8 Agent / Agency Portal & CRM (`/en/agents`, `/en/portal/agent`)
- **Status:** **PASS**
- **Evidence:** Agent portal CRM pipeline, listings, branches, and packages load with 0 console errors (`zameenzone.spec.ts` Test 3).

### 2.9 Billing, Packages, Payments & Refunds (`/en/portal/finance`, `/en/checkout/sandbox`)
- **Status:** **PASS (Sandbox Payment Mode Labeled)**
- **Evidence:** Integer `BigInt` paisa arithmetic, idempotent webhooks, manual bank-transfer upload/verification, and dual-approval refunds verified (`tests/unit/billing.test.ts`). Live gateway checkout stays disabled (`payments_live=false`, clearly labeled sandbox).

### 2.10 Verification & Moderation (`/en/portal/verifier`, `/en/admin`)
- **Status:** **PASS**
- **Evidence:** Strict SRS §30 access matrix enforced (`tests/unit/phase-d-surface-isolation.test.ts`); Super Admin cannot bypass `VERIFIER`/`FINANCE` restrictions on private documents or refunds.

### 2.11 Support Desk (`/en/support`)
- **Status:** **PASS**
- **Evidence:** Guest visits check `/api/v1/auth/session` first without triggering a 401 console error; authenticated ticket submission + SLA tracking works.

### 2.12 CMS & Legal Pages (`/en/news`, `/en/legal/[slug]`)
- **Status:** **PASS**
- **Evidence:** Draft legal notices and FAQs seeded by `db:seed:reference`; CMS creation, approval/publish, and revision rollback verified.

### 2.13 Property & Tenancy Management (`/en/portal/tenancy`)
- **Status:** **PASS**
- **Evidence:** Tenancy lease creation, 3-month rent schedules, mark paid, maintenance requests, and deposit release verified (`zameenzone.spec.ts` Test 3 + `phase-e-modules.test.ts`).

### 2.14 Admin Surface, Bootstrap, Invitations & Status (`/en/admin`, `/en/admin/login`, `/en/admin/status`)
- **Status:** **PASS**
- **Evidence:**
  - `APP_SURFACE=admin` redirects `/` -> `/en/admin/login` and blocks public routes/APIs (`404`); `APP_SURFACE=public` returns `404` for all `/admin` and `/api/admin/v1/*` routes and has zero admin links.
  - `npm run admin:bootstrap` creates the first Super Admin, sends email, prints the one-time set-password link to the operator terminal, and refuses a second bootstrap.
  - Mandatory TOTP MFA enrollment at first login, protected `/en/admin/status`, and end-to-end staff invitation (`VERIFIER`) -> Mailpit email -> set-password -> MFA verified against live `:3001` server.
  - Public `/api/v1/health` returns only `{ status, db, timestamp }` without leaking counts, job logs, or config.

### 2.15 AI AVM & Market Analytics (`/en/invest`, `/en/tools`, `/en/tools/valuation`)
- **Status:** **PASS**
- **Evidence:** Computes strictly from real published listings and shows `"Not enough data yet"` when below threshold (`n < 3`, `tests/unit/phase-c-auth-seed.test.ts` + live `/api/v1/analytics/prices` check).
