# ZAMEENZONE — Live System & Codebase Audit

**Audit Date:** 2026-12-06  
**Branch:** `production-ready` (branched from `main` at `f969dea`)  
**Target Audited:** Existing SQLite Sandbox Prototype (`next build --no-lint` + `next start` on `http://127.0.0.1:3099`, Playwright Chromium headless, desktop `1280x800` & mobile `390x844`, locales `en` & `ur`).

> **Truth Policy:** This audit supersedes earlier `complete` claims in `PROGRESS.md` and `TRACEABILITY.md`. Every status below reflects direct execution and code inspection during Phase A.

---

## 1. Build, Test & Infrastructure Baseline

| Check | Result | Observed Evidence |
| --- | --- | --- |
| `npm run typecheck` | **PASS** | `tsc --noEmit` exited 0. |
| `npm run lint` | **PASS (with 3 warnings)** | `eslint .` exited 0; 3 `@next/next/no-img-element` warnings in `ListingCard.tsx`, `listings/[id]/page.tsx`, `brochure/page.tsx`. |
| `npm run build` | **FAIL (OOM)** | Crashes with `FATAL ERROR: Zone Allocation failed - process out of memory` during parallel lint + typecheck workers (`next build --no-lint` with `--max-old-space-size=1536` succeeds). |
| `npm test` (Vitest) | **FAIL (1/23)** | 22 passed, 1 failed (`tests/unit/verification-privacy-audit.test.ts > blocks deletion when user is under active legal hold (TC-020)` timed out at 5000ms due to SQLite lock contention under parallel Vitest workers). Runs against seeded `dev.db` rather than an isolated throwaway Postgres test DB. |
| Stylesheet & Layout (Desktop) | **PASS** | Stylesheet compiled & loaded (`69` CSS rules on standard pages, `191` with MapLibre). `header`, `nav`, `main`, `footer` visible with non-transparent backgrounds and proper spacing. |
| Mobile Layout (`390x844`) | **FAIL** | **All 25 audited routes** in both `en` and `ur` overflow horizontally (`scrollWidth: 471px–472px` vs `clientWidth: 390px`) caused by `SiteHeader` top action bar (`shrink-0` logo + language switcher + auth buttons). |
| Production Readiness | **FAIL** | Uses SQLite (`file:./dev.db`), seeded demo users/data, hardcoded credentials in UI & `seed.ts`, local-disk uploads (`./storage/uploads`), in-memory rate limiter (`Map`), and `/[locale]/dev/outbox` accessible in `NODE_ENV=production`. |

---

## 2. Module-by-Module Audit (PASS / FAIL)

### 2.1 Public Marketplace & Homepage (`/en`, `/ur`)
- **Status:** **FAIL (Mobile overflow & demo coupling)**
- **Steps & Evidence:** Visited `/en` and `/ur` at `1280x800` and `390x844`. HTTP 200, 0 console errors, `dir="rtl"` set on `/ur`. Desktop renders hero, 8 service tiles, Sahiwal spotlight, and 6 featured cards. Mobile overflows (`471px`). Homepage queries seeded demo counts and shows `"Sandbox Demo Environment"` banner + `Dev Outbox` link in header.

### 2.2 Search & Filters (`/en/buy`, `/en/rent`, `/api/v1/search`)
- **Status:** **FAIL (Critical logic & state sync bugs)**
- **Steps & Evidence:**
  1. Visited `/en/buy` (`110 active listings found`). Selected `City = Sahiwal` and clicked `Apply Filters`. Results updated to `39 active listings`, **but URL stayed `http://127.0.0.1:3099/en/buy` (`urlSynced: false`)**.
  2. Reloaded page: `#filter-city` reset to `""` (`survivedReload: false`).
  3. Searched keyword `"Farid Town Sahiwal"` with City=`""`: returned all `39` Sahiwal listings instead of filtering to Farid Town. Root cause in `src/adapters/local/search-engine.ts:118`: `if (normalizedTerms.length > 0 && !nlParsed?.city && !nlParsed?.subType && !nlParsed?.maxPriceRupees)` drops all other search terms whenever the NL parser detects city/subtype/price.
  4. Navigated to `Page 2 of 10`, changed City to `Lahore`: `SearchResultsView` fetched `page=2` for Lahore instead of resetting `page` to `1`, producing silent empty results with no pagination bar (`after=""`).
  5. Missing SRS filters: price lakh/crore text parsing, area min/max + unit conversion, bathrooms `N+`, furnished, amenities (AND/OR), posted-within, descendant city/society/phase/block resolution, and map bounds/radius integration.

### 2.3 Authentication, OTP, MFA & Outbox (`/en/login`, `/en/register`, `/en/verify-otp`, `/en/reset-password`, `/en/dev/outbox`)
- **Status:** **FAIL (Security & production blockers)**
- **Steps & Evidence:**
  1. All 11 seeded role logins succeeded via `/api/v1/auth/login` (with `otplib` TOTP for staff).
  2. `/en/login` renders a hardcoded `"Demo Seeded Accounts"` box displaying the shared demo password and staff TOTP secret (`JBSWY3DPEHPK3PXP`).
  3. `/en/dev/outbox` and `/ur/dev/outbox` return **HTTP 200** and render database outbox messages even when `NODE_ENV=production` (`next start`). `/api/v1/dev/outbox` returns 403 instead of 404.
  4. No real email provider adapter (Resend/SMTP) exists; production cannot send OTPs or password-reset links.
  5. No bootstrap admin CLI (`admin:bootstrap`) or staff invitation flow exists.

### 2.4 Customer Dashboard & Account Management (`/en/dashboard`)
- **Status:** **FAIL (Incomplete minor features)**
- **Steps & Evidence:** Logged in as `customer@zameenzone.pk` and visited `/en/dashboard` (HTTP 200, 9 buttons, tabs `OVERVIEW`, `MESSAGES`, `VISITS`, `OFFERS`, `PROFILE`, `SECURITY`, `PRIVACY`).
  - `PROFILE` tab only edits `Full Name` and `Marla Standard` — missing phone, city, bio, WhatsApp number, public visibility toggles (`showPhonePublic`, `showEmailPublic`), locale/currency/notification alert preferences, and **password change**.
  - `SECURITY` tab exposes raw TOTP secret text without QR code rendering (`qrcode` unused) and has no disable-MFA or password-change action.

### 2.5 Listing Creation, Detail, Brochure & Compare (`/en/listings/new`, `/en/listings/[id]`, `/en/compare`)
- **Status:** **PARTIAL / FAIL (Media storage & empty states)**
- **Steps & Evidence:** Visited `/en/listings/ZS-2026-000125`, `/brochure`, `/en/listings/new`, `/en/compare` (HTTP 200 on `next start`).
  - Media upload saves to local disk (`./storage/uploads`), which is ephemeral/broken on Vercel serverless and lacks direct-to-storage presigned uploads.
  - Listing creation has no edit flow UI (`PATCH /api/v1/listings/[id]` exists in API only) and no society/phase/block selector.
  - `/en/compare` with no `?ids=` falls back to showing 3 random published listings instead of an empty comparison state.

### 2.6 GIS Plot Finder & Societies (`/en/plot-finder`, `/en/societies`, `/en/portal/society`)
- **Status:** **PARTIAL (Mock/demo labels, local Turf only)**
- **Steps & Evidence:** Visited `/en/plot-finder` and `/en/societies` (HTTP 200, MapLibre GL canvas renders, Turf radius/polygon queries return results).
  - Hardcoded to demo copy (`"Explore synthetic demo societies"`).
  - `/en/portal/society` allows GeoJSON/KML import into existing societies only; no UI to create/manage a society, phases, or blocks.

### 2.7 Developer Projects & Reservations (`/en/projects`, `/en/portal/developer`)
- **Status:** **PARTIAL**
- **Steps & Evidence:** Visited `/en/projects` and `/en/portal/developer` as `developer@zameenzone.pk` (HTTP 200). Reservations exist, but expiry enforcement is only in `jobs/runner.ts` (not enforced at query time) and there is no PostgreSQL partial unique index enforcing one active reservation per unit (`status='ACTIVE'`). Developer portal lacks unit/phase management and reservation cancellation UI.

### 2.8 Agent / Agency Portal & CRM (`/en/agents`, `/en/portal/agent`)
- **Status:** **PARTIAL**
- **Steps & Evidence:** Logged in as `agent1@zameenzone.pk` and visited `/en/portal/agent` (HTTP 200, 32 buttons). Listings, CRM pipeline, and billing tabs render, **but** no UI exists to manage agency branches, invite/manage agency employees, or view commission breakdowns, and `/en/agents` hardcodes `"Directory of 20 seeded Pakistani agencies"`.

### 2.9 Billing, Packages, Payments & Refunds (`/en/portal/finance`, `/en/checkout/sandbox`)
- **Status:** **FAIL (Incomplete workflow & access UX)**
- **Steps & Evidence:** Logged in as `finance@zameenzone.pk` (`HTTP 200`) and `admin@zameenzone.pk` (`HTTP 200` showing blank `"Sign in as finance@zameenzone.pk"`).
  - `finance/page.tsx` only lets a finance user *request* a dual-approval refund; there is **no UI for a second finance officer to approve/reject pending refunds**.
  - No `payments_live` feature flag guard or manual bank-transfer receipt upload + finance verification flow.

### 2.10 Verification & Moderation (`/en/portal/verifier`)
- **Status:** **FAIL (Broken UX separation & missing flows)**
- **Steps & Evidence:** Logged in as `verifier@zameenzone.pk` (HTTP 200, 76 buttons).
  - Embeds `"Request Verification (Any User)"` inside the staff verifier portal instead of the customer/agent dashboard.
  - No evidence viewer/download link for private documents (`/api/v1/media/private/[key]`), no appeal submission/review UI, and no verification rejection/request-evidence reason input.

### 2.11 Support Desk (`/en/support`, `/en/portal/support`)
- **Status:** **FAIL (Console error for guests)**
- **Steps & Evidence:** Visiting `/en/support` while logged out fires `GET /api/v1/support/tickets` unauthenticated, producing a **401 Unauthorized** network failure and console error in the browser.

### 2.12 CMS & Legal Pages (`/en/news`, `/en/legal/[slug]`, `/en/portal/cms`)
- **Status:** **PARTIAL**
- **Steps & Evidence:** Logged in as `cms@zameenzone.pk` and visited `/en/portal/cms` (HTTP 200). Supports create/list only — missing edit, approval workflow, revision history viewer, rollback UI, and scheduled publish date picker.

### 2.13 Property & Tenancy Management (`/en/portal/tenancy`)
- **Status:** **FAIL (403 error for Admin & read-only UX)**
- **Steps & Evidence:** Visiting `/en/portal/tenancy` as `admin@zameenzone.pk` fires `GET /api/v1/tenancy` and receives **403 Forbidden** (console error). Portal only displays seeded tenancies and a `Mark Paid` button — no UI to create properties, tenancies, rent schedules, or maintenance requests.

### 2.14 Admin, Audit & Governance (`/en/portal/admin`, `/api/v1/admin/*`)
- **Status:** **FAIL (Not isolated & major missing admin features)**
- **Steps & Evidence:** Logged in as `admin@zameenzone.pk`, `compliance@zameenzone.pk`, and `auditor@zameenzone.pk` (HTTP 200).
  - **No Admin Surface Separation:** Admin UI and `/api/v1/admin/*` run on the same public app surface, share the `zz_session` cookie, and appear in `/en/portal` links.
  - **Hardcoded secret:** `portal/admin/page.tsx:69` prints `(secret: JBSWY3DPEHPK3PXP)` in error output.
  - **Missing Admin Portals/Controls:** Fetches `pendingApprovals` in `AdminData` but never renders dual-approval controls; no user search/suspend/unsuspend UI; no staff invitation or role management UI; no system config/tax preset editor; no package/pricing editor; no geography/taxonomy management; no data-export/deletion/legal-hold management; no dedicated health dashboard.

### 2.15 AI AVM, Analytics & Calculators (`/en/invest`, `/en/tools`, `/en/tools/valuation`)
- **Status:** **FAIL (Demo data dependency)**
- **Steps & Evidence:** `/en/invest` renders hardcoded seeded `MarketIndex` demo series (`DEMO / ILLUSTRATIVE DATA`) rather than computing from real marketplace data with `"not enough data yet"` empty states.

---

## 3. Prioritized Bug & Gap List

### P0 — Critical Blockers (Security, Data, Broken Core)
1. **Database is SQLite with seeded demo accounts/data** — must move to PostgreSQL (`DATABASE_URL` + `DIRECT_URL`), remove all fake business/user data, and add `admin:bootstrap` + staff invite flow.
2. **`/dev/outbox` accessible in production** (`/[locale]/dev/outbox` returns 200 in `next start`) and hardcoded credentials/TOTP secrets in `login/page.tsx`, `portal/admin/page.tsx`, and `seed.ts`.
3. **No Admin Surface Separation** — public and admin share routes, API prefix (`/api/v1`), session cookie, secret, and links; requires `APP_SURFACE` (`public` | `admin`) isolation + `/api/admin/v1` with distinct cookie/secret/CSRF/MFA step-up/IP allowlist.
4. **Search & Filter Bugs** (`SearchResultsView.tsx` + `search-engine.ts`): URL state not synced, reload loses filters, NL parser drops co-occurring keywords (`"Farid Town Sahiwal"`), pagination doesn't reset on filter change, and missing SRS filter parameters.
5. **Local-only infrastructure** — in-memory rate limiter, local-disk file storage (incompatible with Vercel serverless), no real email provider.

### P1 — High Severity (Broken UX, Missing Flows, Console Errors)
6. **Mobile horizontal overflow (`471px > 390px`) on all 25 routes** in `SiteHeader`.
7. **Console 401 on `/support`** for unauthenticated visitors; **console 403 on `/portal/tenancy`** for admin.
8. **Missing minor & account features**: password change, full profile/privacy visibility editing, QR code MFA setup, account alert preferences.
9. **Incomplete Staff Portals**: Admin portal missing user/role/invite/dual-approval/config/packages/geography/legal-hold/health UIs; Finance missing dual-approval approve/reject & manual bank receipt flow; Verifier missing evidence download & appeal flow; CMS missing edit/revision/rollback; Developer/Society/Tenancy portals missing create/manage flows.
10. **Query-time correctness**: Listing expiry and reservation timeout must be enforced at query time without depending on cron ticks.
11. **`next build` memory crash** during combined lint + typecheck workers and **Vitest SQLite lock timeout** on `TC-020`.

### P2 — Medium Severity (Polish, Empty States, Analytics & Design)
12. **Analytics & AVM demo coupling**: `/invest` shows seeded demo chart instead of real data / `"not enough data yet"` empty state.
13. **Empty states & Compare fallback**: `/compare` shows arbitrary listings instead of empty state; portals show `"Sign in as demo@..."` copy.
14. **Design system & Urdu Nastaliq polish**: Unify spacing, borders, typography, and RTL layout across all pages after functional phases pass.
