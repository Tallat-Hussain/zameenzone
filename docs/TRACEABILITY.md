# ZAMEENZONE — Requirements Traceability Matrix

Links SRS requirements and test cases (`TC-001`..`TC-020`) plus production hardening tests to modules, source files, and verified automated suites.

## Test Case Mapping

| Test ID | Scenario | Module | Primary Files | Automated Test | Status |
| --- | --- | --- | --- | --- | --- |
| TC-001 | Valid registration & email verification | `auth` | `src/modules/auth/service.ts`, `src/app/api/v1/auth/register/route.ts` | `tests/unit/phase-c-auth-seed.test.ts` | verified |
| TC-002 | Invalid OTP rejected & production email fail-closed | `auth` | `src/adapters/email/provider-email-sender.ts`, `src/app/api/v1/auth/verify-otp/route.ts` | `tests/unit/phase-c-auth-seed.test.ts` | verified |
| TC-003 | Incomplete property validation error | `listings` | `src/modules/listings/validators.ts` | `tests/unit/state-machines.test.ts` | verified |
| TC-004 | Full filter matrix, URL sync & Urdu/Roman Urdu search | `search` | `src/adapters/postgres/search-engine.ts`, `src/app/api/v1/search/route.ts` | `tests/unit/phase-e-filters.test.ts`, `tests/e2e/zameenzone.spec.ts` | verified |
| TC-005 | Unauthorized edit / cross-tenancy IDOR denied | `listings`, `tenancy`, `authz` | `src/lib/authz.ts`, `src/modules/tenancy/service.ts` | `tests/unit/authz.test.ts`, `tests/unit/phase-e-modules.test.ts` | verified |
| TC-006 | Independent moderation (self-approval blocked) -> searchable | `listings` | `src/modules/listings/service.ts`, `src/lib/state-machines/listing.ts` | `tests/unit/phase-e-modules.test.ts`, `tests/e2e/zameenzone.spec.ts` | verified |
| TC-007 | Expired/Sold/Withdrawn listings excluded at query time | `listings`, `search` | `src/adapters/postgres/search-engine.ts`, `src/jobs/runner.ts` | `tests/unit/phase-e-filters.test.ts`, `tests/unit/jobs-and-dto.test.ts` | verified |
| TC-008 | Malicious upload blocked & quarantined | `media`, `storage` | `src/adapters/local/virus-scanner.ts`, `src/app/api/v1/media/finalize/route.ts` | `tests/unit/phase-f-infra.test.ts` | verified |
| TC-009 | Duplicate payment callback idempotent + manual bank verification | `billing` | `src/modules/billing/service.ts`, `src/app/api/v1/payments/manual/route.ts` | `tests/unit/billing.test.ts`, `tests/unit/phase-f-infra.test.ts` | verified |
| TC-010 | Cross-agency CRM isolation enforced | `organizations`, `crm` | `src/lib/authz.ts`, `src/modules/crm/service.ts` | `tests/unit/phase-e-modules.test.ts` | verified |
| TC-011 | Concurrent unit reservation (partial unique index + `FOR UPDATE`) | `projects` | `src/modules/projects/service.ts`, `prisma/migrations/20261206000002_pg_fts_trgm_partial_indexes` | `tests/unit/reservation-concurrency.test.ts` | verified |
| TC-012 | Verification request, appeal, badge grant/revoke & hash-chained audit | `verification`, `audit` | `src/modules/verification/service.ts`, `src/lib/audit.ts` | `tests/unit/verification-privacy-audit.test.ts`, `tests/unit/phase-e-modules.test.ts` | verified |
| TC-013 | Admin staff invite dual approval, forced MFA & surface isolation | `admin`, `auth` | `src/middleware.ts`, `src/modules/admin/service.ts`, `src/lib/api-auth.ts` | `tests/unit/phase-d-surface-isolation.test.ts` | verified |
| TC-014 | Polygon overlap check & geo bounds/radius queries | `gis`, `search` | `src/adapters/local/geo-repository.ts`, `src/modules/gis/service.ts` | `tests/unit/phase-e-filters.test.ts`, `tests/unit/phase-e-modules.test.ts` | verified |
| TC-015 | AVM & price analytics insufficient data below threshold | `ai`, `analytics` | `src/adapters/local/ai-provider.ts`, `src/modules/analytics/service.ts` | `tests/unit/phase-c-auth-seed.test.ts` | verified |
| TC-016 | SQL/tsquery wildcard & injection safety | `search`, `security` | `src/adapters/postgres/search-engine.ts` | `tests/unit/phase-e-filters.test.ts` | verified |
| TC-017 | Excess refund rejected & dual finance approval | `billing` | `src/modules/billing/service.ts` | `tests/unit/billing.test.ts` | verified |
| TC-018 | Unauthenticated API call returns 401; guest UI stays 0 console error | `auth`, `api` | `src/lib/api-auth.ts`, `src/app/api/v1/auth/session/route.ts` | `tests/unit/phase-d-surface-isolation.test.ts`, `tests/e2e/zameenzone.spec.ts` | verified |
| TC-019 | Staff without MFA or step-up denied; SRS §30 boundaries | `auth`, `authz` | `src/lib/authz.ts`, `src/lib/api-auth.ts` | `tests/unit/phase-d-surface-isolation.test.ts` | verified |
| TC-020 | Deletion under legal hold retains restricted records | `users`, `admin` | `src/modules/users/service.ts`, `src/modules/admin/service.ts` | `tests/unit/verification-privacy-audit.test.ts` | verified |
