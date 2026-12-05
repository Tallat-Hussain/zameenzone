# ZAMEENZONE — Pakistan Real Estate Marketplace & Property Management Platform

ZAMEENZONE is a full-stack, modular-monolith Pakistan real estate marketplace and property management web platform built with **Next.js 15 (App Router)**, **TypeScript (strict)**, **Tailwind CSS**, **Prisma** (SQLite locally / PostgreSQL + PostGIS ready), **next-intl** (English & Urdu RTL), **MapLibre GL JS**, **Recharts**, **Turf.js**, **argon2id**, **otplib**, **sharp**, **Vitest**, and **Playwright**.

> **Benchmark & Disclaimer**: Zameen.com is referenced strictly as a functional benchmark. All branding, copy, layout, SVG assets, fictional housing societies, and market indices are original. Property ads, maps, verification badges, AI estimates, and tax presets are informational only and do not certify legal title or investment returns.

---

## Quick Start (Fresh Clone)

```bash
cp .env.example .env
npm install
npm run db:migrate
npm run seed
npm run dev
```

Open [http://localhost:3000/en](http://localhost:3000/en) (English) or [http://localhost:3000/ur](http://localhost:3000/ur) (Urdu RTL).

- **Sandbox Outbox Viewer** (OTPs, verification emails, SMS): [http://localhost:3000/en/dev/outbox](http://localhost:3000/en/dev/outbox)
- **OpenAPI 3.1 Docs**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

---

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest unit & integration suite |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run db:migrate` | Apply Prisma migrations (`prisma migrate deploy`) |
| `npm run seed` | Seed Pakistan locations, Sahiwal pilot, 240 listings, 20 agencies, 5 projects, 6 fictional societies |
| `npm run reset` | Wipe database cleanly before re-seeding |
| `npm run jobs` | Run one background job tick (expiry, pre-expiry notices, reservation timeouts, reminders, saved searches) |
| `npm run sbom` | Generate CycloneDX 1.5 SBOM (`docs/sbom.cdx.json`) |

---

## Seeded Demo Accounts (Dev / Testing Only)

All seeded accounts share the password: **`Zameen@2026!`**  
All staff accounts have TOTP MFA enabled with Base32 secret: **`JBSWY3DPEHPK3PXP`**

| Role | Email | MFA Required | Portal |
| --- | --- | --- | --- |
| Customer / Buyer | `customer@zameenzone.pk` | No | `/en/dashboard` |
| Property Owner / Landlord | `seller@zameenzone.pk` | No | `/en/dashboard`, `/en/portal/tenancy` |
| Agency Owner + Agent (Org 1: Sahiwal Crescent) | `agent1@zameenzone.pk` | No | `/en/portal/agent` |
| Agent (Org 2: Lahore Meridian) | `agent2@zameenzone.pk` | No | `/en/portal/agent` |
| Developer Representative | `developer@zameenzone.pk` | No | `/en/portal/developer` |
| Housing Society Rep | `society@zameenzone.pk` | No | `/en/portal/society` |
| Verification Officer / Moderator | `verifier@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/verifier` |
| Finance Officer 1 & 2 | `finance@zameenzone.pk` / `finance2@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/finance` |
| Support Officer | `support@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/support` |
| CMS Editor | `cms@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/cms` |
| Compliance Officer | `compliance@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/admin` |
| Auditor | `auditor@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/admin` |
| Super Admin | `admin@zameenzone.pk` | Yes (`JBSWY3DPEHPK3PXP`) | `/en/portal/admin` |

> **Note on `DEV_SKIP_STAFF_MFA`**: Available for local troubleshooting only and hard-ignored whenever `NODE_ENV=production`.

---

## Architecture & Swapping Adapters

- **Domain Modules**: `src/modules/{auth,users,organizations,listings,search,gis,engagement,crm,projects,verification,billing,ai,analytics,tenancy,cms,support,admin}/`
- **Authorization**: `src/lib/authz.ts` (`can(user, action, resource)`) combining RBAC, ABAC, staff MFA enforcement, and organization isolation.
- **State Machines**: `src/lib/state-machines/{listing,verification,lead}.ts` matching SRS Appendix A.
- **Tamper-Resistant Audit Log**: `src/lib/audit.ts` (`writeAuditLog`, `verifyAuditChain`) using SHA-256 hash chaining and field redaction.
- **Ports & Adapters**: Defined in `src/adapters/interfaces.ts` and wired in `src/adapters/registry.ts`.
  To swap an adapter for production:
  1. `EmailSender`: replace `LocalOutboxEmailSender` with AWS SES / Postmark / Resend.
  2. `SmsSender`: replace `LocalOutboxSmsSender` with Twilio / Jazz / Telenor / Meta WhatsApp Business API.
  3. `PaymentGateway`: replace `SandboxPaymentGateway` with JazzCash / Easypaisa / Raast / PayFast merchant adapter implementing `verifyWebhookSignature`.
  4. `FileStorage`: replace `LocalDiskFileStorage` with S3/R2 signed-URL adapter.
  5. `SearchEngine`: replace `LocalSqlSearchEngine` with OpenSearch client.
  6. `GeoRepository`: replace `TurfGeoRepository` with PostGIS spatial queries (`ST_Within`, `ST_DWithin`).
  7. `AiProvider`: set `GEMINI_API_KEY` for Gemini-assisted NL search & description generation, or swap `HybridAiProvider` with a dedicated ML microservice.
  8. `IdentityVerifier`: integrate authorized NADRA / FBR / SECP / PLRA APIs once formal agreements exist.
  9. `VirusScanner`: replace `LocalVirusScanner` with ClamAV (`clamdscan`) stream scanner.

---

## Docker & Production PostgreSQL

```bash
docker compose up --build
```
Set `provider = "postgresql"` in `prisma/schema.prisma` when targeting PostgreSQL in production (`docker-compose.yml` provisions `postgis/postgis:16-3.4`).
