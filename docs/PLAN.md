# ZAMEENZONE — Implementation Plan, Architecture & Prisma Schema Design

## 1. Architecture Overview

ZAMEENZONE is built as a **modular monolith** in Next.js (App Router, strict TypeScript) with domain-driven modules under `src/modules/<domain>/`, versioned REST API handlers under `src/app/api/v1/`, OpenAPI 3.1 spec at `/api/docs`, and ports/adapters under `src/adapters/`.

### Directory Layout
```
src/
  app/
    [locale]/                # next-intl localized routes (en, ur with RTL)
      (public)/              # Homepage, Buy, Rent, Projects, Plot Finder, Agents, Societies, Invest, Tools, News, Legal
      (auth)/                # Login, Register, Verify OTP, Reset Password, MFA
      dashboard/             # Customer portal (favorites, collections, enquiries, visits, offers, messages, alerts, profile, privacy)
      portal/
        agent/               # Agent/Agency portal (listings, CRM, leads, employees, branches, reports, subscriptions, promotions)
        developer/           # Developer portal (projects, phases, buildings, floors, units, reservations, installments, progress)
        society/             # Housing society portal (boundaries, phases/blocks, plots, NOCs, charges, notices)
        verifier/            # Verification & moderation officer portal (listing moderation, verification cases, appeals, fraud)
        finance/             # Finance portal (invoices, payments, settlements, refunds, dual-approval)
        support/             # Support portal (tickets, SLA, disputes, complaints)
        cms/                 # CMS portal (pages, news, blog, area guides, FAQs, banners, revisions)
        tenancy/             # Property & tenancy management (portfolios, tenancies, rent schedules, maintenance, inspections)
        admin/               # Admin portal (users, roles, packages, config, feature flags, audit viewer, health, dual-approval)
      dev/outbox/            # Local sandbox outbox viewer for OTPs, emails, SMS, WhatsApp messages
    api/
      v1/                    # REST API route handlers matching SRS §28 + full domain endpoints
      docs/                  # OpenAPI 3.1 JSON + Swagger/interactive API docs UI
  modules/
    auth/
    users/
    organizations/
    locations/
    listings/
    search/
    gis/
    engagement/
    crm/
    projects/
    verification/
    billing/
    ai/
    analytics/
    tenancy/
    cms/
    support/
    admin/
  adapters/
    interfaces.ts            # Port contracts (EmailSender, SmsSender, PaymentGateway, FileStorage, SearchEngine, GeoRepository, AiProvider, IdentityVerifier, VirusScanner)
    registry.ts              # Adapter wiring from validated env
    local/                   # Sandbox implementations (SQLite/DB outbox, local disk storage, Turf geo, rule+Gemini AI, HMAC sandbox payment, EICAR/magic-byte scanner)
  lib/
    env.ts                   # Boot-time Zod env validation
    db.ts                    # Prisma client singleton
    money.ts                 # BigInt paisa Money helper + PKR Crore/Lakh formatting
    units.ts                 # Marla (225/250/272.25), Kanal, Acre, Hectare, SqFt, SqYd, SqM conversions
    calculators.ts           # Mortgage, installment, ROI, rental yield, construction cost, configurable tax/transfer/CGT
    crypto.ts                # AES-256-GCM field encryption for CNIC/passport, SHA-256 chain hashing, HMAC verification, CNIC masking
    authz.ts                 # Central can(user, action, resource) RBAC + ABAC + org scoping
    audit.ts                 # Append-only hash-chained AuditLog writer + verifyAuditChain()
    api-response.ts          # Standard { success, data } / { success: false, error: { code, message, details } } envelope + error mapping
    rate-limit.ts            # Sliding-window rate limiter + bot/scraping protection headers
    state-machines/          # Listing, Verification, Lead, Unit, Support Ticket explicit transition guards
    openapi.ts               # OpenAPI 3.1 generator
  jobs/
    runner.ts                # Background worker (npm run jobs) + tick() invoked by protected /api/v1/admin/jobs/tick
  i18n/
    en.json
    ur.json
prisma/
  schema.prisma
  seed.ts
  reset.ts
```

### Core Invariants & Security Architecture
1. **Authorization (`can(user, action, resource)`)**:
   - Combines RBAC (role permissions), ABAC (ownership, assignment, MFA status, verification level, dual approval), and organization isolation (`orgId === resource.organizationId`).
   - Enforced in every API route handler and server action.
   - `ADMIN` does NOT automatically receive `document:read_private` or `finance:refund` / `finance:settlement_write` (SRS §30 matrix).
   - Staff roles (`ADMIN`, `VERIFIER`, `FINANCE`, `SUPPORT`, `CMS_EDITOR`, `COMPLIANCE`, `AUDITOR`) require MFA (`mfaEnabled && session.mfaVerified`), except when `DEV_SKIP_STAFF_MFA=true` AND `NODE_ENV !== "production"`.
2. **State Machines**:
   - No raw Prisma `status` updates outside `transitionListing()`, `transitionVerification()`, `transitionLead()`, `reserveUnitAtomic()`.
   - Listing approval checks `actor.id !== listing.authorId` (BR-006, BR-011).
   - Material edits on `PUBLISHED` listings snapshot a `ListingVersion` and transition back to `SUBMITTED` (BR-024).
3. **Tamper-Resistant Hash-Chained Audit Log**:
   - Every sensitive action writes an `AuditLog` row storing `prevHash` (SHA-256 of previous row or `"GENESIS"`) and `entryHash = sha256(prevHash + seq + action + actorId + resourceType + resourceId + payloadHash + createdAt)`.
   - Redacts sensitive fields (`password`, `cnic`, `otp`, `secret`, `token`) before logging (SEC-038).
   - `verifyAuditChain()` walks rows in sequence order and returns `{ valid, checkedCount, brokenAtId? }`.
4. **Dual Approval**:
   - Sensitive operations (`REFUND_PAYMENT`, `GRANT_PRIVILEGED_ROLE`, `REVOKE_BADGE`) create an `ApprovalRequest` (`PENDING`) when initiated by officer A and execute only when a different authorized officer B (`approverId !== requesterId`) approves it.
5. **Ports & Adapters**:
   - Swapping SQLite/local-disk/Turf/mock-gateway for PostgreSQL/PostGIS/OpenSearch/S3/Redis/Stripe-JazzCash requires implementing the interface in `src/adapters/interfaces.ts` and registering it in `src/adapters/registry.ts`.

---

## 2. Full Prisma Schema Design (Portable: SQLite & PostgreSQL, No Prisma Enums)

All enum-like fields use `String` with Zod validation constants. Money fields use `BigInt` (paisa, 100 paisa = 1 PKR). Geometry uses `Float` lat/lng plus `String` GeoJSON.

### Entities by Domain
- **Identity & Access**: `User`, `UserRole`, `Session`, `OtpChallenge`, `LoginHistory`, `BlockedUser`
- **Profiles & Governance**: `UserProfile`, `UserPreference`, `ConsentRecord`, `DataExportRequest`, `DeletionRequest`, `LegalHold`, `RetentionPolicy`
- **Organizations**: `Organization`, `AgencyBranch`, `OrganizationMember`
- **Locations & GIS**: `LocationNode`, `Society`, `SocietyPhase`, `SocietyBlock`, `PlotPolygon`, `GisLayerVersion`, `NearbyPoi`
- **Properties & Listings**: `Property`, `Listing`, `ListingVersion`, `ListingStatusHistory`, `ListingMedia`, `ListingPriceHistory`, `WantedAd`
- **Search & Buyer Engagement**: `Favorite`, `Collection`, `CollectionItem`, `SavedSearch`, `Enquiry`, `Conversation`, `Message`, `Appointment`, `AvailabilitySlot`, `PropertyOffer`, `OfferHistory`, `Notification`, `NotificationPreference`, `Review`
- **CRM**: `CrmCustomer`, `Lead`, `LeadActivity`, `FollowUp`, `CommissionRecord`
- **Developers & Projects**: `DeveloperProject`, `ProjectPhase`, `ProjectBuilding`, `ProjectFloor`, `ProjectUnit`, `InstallmentPlan`, `UnitReservation`, `ConstructionUpdate`
- **Verification & Trust**: `VerificationRequest`, `VerificationEvidence`, `VerificationDecision`, `BadgeGrant`, `FraudReport`, `OwnershipDispute`
- **Billing & Monetization**: `PackagePlan`, `Subscription`, `PromotionCampaign`, `Coupon`, `Invoice`, `Payment`, `Refund`
- **AI & Analytics**: `ValuationReport`, `MarketIndex`, `PriceStatSnapshot`
- **Property & Tenancy Management**: `Tenancy`, `RentSchedule`, `MaintenanceRequest`, `PropertyInspection`, `SecurityDeposit`
- **CMS, Support & Admin**: `CmsContent`, `CmsRevision`, `SupportTicket`, `TicketMessage`, `SystemConfig`, `FeatureFlag`, `ApprovalRequest`, `AuditLog`, `OutboxMessage`, `JobRun`

---

## 3. Phased Execution Plan

- **Phase 0**: SRS review, architecture notes, Prisma schema design, `/docs/{PLAN,DECISIONS,PROGRESS,TRACEABILITY}.md`. (Current)
- **Phase 1**: Next.js + TS + Tailwind + shadcn-style UI primitives, env validation, Prisma schema + SQLite migration, seed skeleton, design system tokens, next-intl (`en`/`ur` + RTL), API response envelope, `can()` authz, hash-chained `AuditLog`, adapters & `/dev/outbox`, rate limiter, security headers.
- **Phase 2**: Auth (register, OTP, email verify, login/logout, reset, TOTP MFA, sessions list/terminate, login history, suspicious login, multi-role switch), profiles, privacy settings, organizations/agencies/branches/employees.
- **Phase 3**: Location hierarchy & categories, listing wizard (drafts, photos with sharp + virus/magic-byte check, floor plans, amenities, map pin, relationship declaration, duplicate detection, revision/price history, renew/archive/mark sold, expiry), moderation queue (different-user approval, material-edit re-review), search (filters, sort, Urdu/Roman Urdu, synonyms, NL search, saved searches, compare, similar), listing detail, favorites/collections, homepage, SEO (sitemap, robots, JSON-LD).
- **Phase 4**: Enquiries, secure messaging, visit scheduling & availability, non-binding offers, notifications & preferences, reviews & moderation, buyer dashboard.
- **Phase 5**: Agent/agency portal, CRM pipeline (Figure 6), lead scoring, commissions, reports, packages, subscriptions, promotions, coupons, invoices, HMAC sandbox checkout & webhook idempotency, dual-approval refunds.
- **Phase 6**: GIS map search (MapLibre GL JS + OSM/Satellite), clustering, radius & Turf polygon search, price heatmap, housing society portal, Plot Finder (approved vs proposed, source/version/date, GeoJSON/KML import, overlap detection), developer portal (Project > Phase > Building > Floor > Unit, atomic concurrency-safe reservations, installments, construction progress).
- **Phase 7**: Verification workflow (Figure 5), encrypted/masked CNIC & private evidence routes, 7 scoped badge levels, officer queue, appeals, dual-approval revocation, fraud reports, ownership disputes, support tickets & SLA.
- **Phase 8**: Calculators (area converter, mortgage, installment, rental yield, ROI, construction cost, affordability, configurable tax/transfer/CGT), AVM valuation (comparables threshold, range, model version, label), market analytics & price indices (sample size suppression), invest pages, AI NL search & description generator (rule fallback + Gemini if keyed).
- **Phase 9**: Admin portal (config, tax rates, packages, feature flags, dual-approval queue, hash-chained audit viewer + verify, health), CMS (pages, news, blog, area guides, FAQs, banners, revisions, scheduled publish, rollback, draft legal pages), tenancy management (portfolios, tenancies, rent schedule, maintenance, inspections, deposits, statements), data export & deletion respecting legal holds, printable brochure.
- **Phase 10**: Security review (`SEC-001..042`), WCAG 2.2 AA accessibility pass, performance pass, GitHub Actions CI + CycloneDX SBOM script + Dockerfile + docker-compose.yml, full Vitest + Playwright e2e (`TC-001..020`), OpenAPI verification, final README & report.
