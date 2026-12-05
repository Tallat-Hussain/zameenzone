# ZAMEENZONE — Build Progress & Requirement Checklist

## Phase Status

- [x] **Phase 0**: Read SRS, write implementation plan, architecture notes, full Prisma schema design, initial docs.
- [x] **Phase 1**: Foundation (scaffold, env validation, Prisma schema & migrations, seed, design system, i18n/RTL, response envelope, error handling, `can()` authz, hash-chained audit log, adapters, `/dev/outbox`, rate limiting, security headers).
- [x] **Phase 2**: Identity (auth, OTP, email verify, MFA, sessions, login history, suspicious login, multiple roles, profiles, privacy settings, organizations/agencies/branches/employees).
- [x] **Phase 3**: Core Marketplace (taxonomy, locations, listing wizard & lifecycle, media, moderation queue, search + Urdu/Roman Urdu + NL + compare, listing detail, favorites/collections, homepage, SEO).
- [x] **Phase 4**: Engagement (enquiries, secure messaging, visit scheduling, non-binding offers, notifications, reviews, buyer dashboard).
- [x] **Phase 5**: Business (agent/agency portal, CRM pipeline, packages, subscriptions, promotions, coupons, invoices, HMAC payments & refunds).
- [x] **Phase 6**: GIS & Projects (map search, societies portal, Plot Finder, polygon/radius search, heatmap, developer portal, inventory hierarchy, atomic reservations).
- [x] **Phase 7**: Trust (verification workflow Figure 5, 7 badge levels, officer queue, appeals, revocation, fraud reports, ownership disputes, support desk & SLA).
- [x] **Phase 8**: Intelligence & Tools (calculators, area converter, AVM, market analytics & price indices, invest pages, NL search, description generator).
- [x] **Phase 9**: Admin, CMS, Feature Flags, Audit Viewer, Health, Tenancy Management, Data Export & Deletion (with legal holds), Printable Brochures.
- [x] **Phase 10**: Hardening (SEC-001..042 audit, WCAG 2.2 AA pass, CI/SBOM/Docker, Vitest & Playwright e2e TC-001..020, OpenAPI verification, README, Tailwind v4 `postcss.config.mjs` & RTL `.skip-link` visual verification across all routes).

---

## Requirement Status Legend
`done` | `partial` | `out_of_scope`

### System & Platforms
| ID | Description | Status |
| --- | --- | --- |
| SYS-001 | Public website | done |
| SYS-002 | Android application | out_of_scope (adapter-ready REST API v1) |
| SYS-003 | iOS application | out_of_scope (adapter-ready REST API v1) |
| SYS-004 | Customer portal (`/dashboard`) | done |
| SYS-005 | Agent portal (`/portal/agent`) | done |
| SYS-006 | Developer portal (`/portal/developer`) | done |
| SYS-007 | Housing society portal (`/portal/society`) | done |
| SYS-008 | Administration portal (`/portal/admin`) | done |
| SYS-009 | Verification portal (`/portal/verifier`) | done |
| SYS-010 | Finance portal (`/portal/finance`) | done |
| SYS-011 | CRM (`/portal/agent` CRM tab + `/api/v1/crm`) | done |
| SYS-012 | CMS (`/portal/cms` + `/api/v1/cms`) | done |
| SYS-013 | GIS platform (`/plot-finder`, `/api/v1/maps/properties`) | done |
| SYS-014 | AI platform (`/tools/valuation`, `/api/v1/valuations`, `/api/v1/ai/describe`) | done |
| SYS-015 | Analytics platform (`/invest`, `/api/v1/analytics/prices`) | done |
| SYS-016 | Partner portal (`/portal` + org onboarding) | partial (covered via developer/society/agency portals) |
| SYS-017 | Support portal (`/support`, `/portal/support`) | done |
| SYS-018 | Security operations portal (`/portal/admin` audit & health) | done |

### Functional & Non-Functional Requirements Summary
- **FR-AUTH-001..015**: `done` (`008` social login & `014` passkeys `out_of_scope` per prompt)
- **FR-USR-001..010**: `done` (profiles, preferences, privacy visibility, export, blocked users, verification level)
- **FR-LST-001..028**: `done` (`020` CSV/bulk upload & `026` transfers `partial` via API/JSON; `021` VR tours `out_of_scope`)
- **FR-SRC-001..022**: `done` (filters, sort, map, radius, society, NL, Urdu/Roman Urdu, synonyms, saved search, similar, compare, sponsored labels)
- **FR-GIS-001..016 & FR-PLT-001..012**: `done` (OSM + Satellite MapLibre, Turf radius & GeoJSON polygon search, Plot Finder approved vs proposed, GeoJSON/KML import with overlap check; shapefile import `partial` via GeoJSON/KML)
- **FR-BUY-001..015 & FR-SEL-001..012**: `done` (favorites, collections, compare, enquiries, visits, non-binding offers, fraud reports, wanted ads)
- **FR-AGT-001..020 & FR-CRM-001..015**: `done` (agency registration, branches, employees, Figure 6 CRM pipeline, lead scoring, commissions, org isolation)
- **FR-DEV-001..020 & FR-SOC-001..014**: `done` (Project>Phase>Building>Floor>Unit, installments, construction updates, atomic unit reservations)
- **FR-VER-001..020**: `done` (encrypted/masked CNIC & passport, 7 badge levels, Figure 5 workflow, appeals, dual-approval revocation, integration-failure guard; live NADRA/PLRA `out_of_scope`)
- **FR-COM-001..015 & FR-APT-001..010**: `done` (enquiries, secure messaging, spam flags, visit scheduling & reminders via jobs runner; sandbox email/SMS via `/dev/outbox`)
- **FR-PAY-001..018**: `done` (packages, subscriptions, promotions, coupons, pre-payment fee disclosure, HMAC webhook idempotency, dual-approval capped refunds; live gateways `out_of_scope`)
- **FR-AI-001..014**: `done` (AVM with comparables threshold & uncertainty range, model version/date, factors, disclaimer, NL search, description generator)
- **FR-ANA-001..015 & FR-CAL-001..012**: `done` (Recharts indices, sample-size suppression `<3`, area converter, mortgage, installments, construction, yield, ROI, affordability, configurable taxes)
- **FR-PM-001..015**: `done` (lean Tier 3: portfolios, tenancies, rent schedules & reminders, maintenance, deposits, occupancy)
- **FR-CMS-001..015 & FR-SUP-001..012**: `done` (CMS content, revisions, scheduled publish, rollback, draft legal pages, support tickets with SLA)
- **FR-ADM-001..023**: `done` (config, tax rates, packages, feature flags, dual-approval requests, hash-chained audit viewer + verification, health, jobs tick)
- **SEC-001..042, PRV-001..015, BR-001..025, DR-001..010**: `done` (automated tests + CI workflow + SBOM + backup script + DR runbook; cloud KMS/WAF/pen-test operational in prod)
- **TC-001..020**: `done` (verified across Vitest unit/integration suite and Playwright E2E suite)
