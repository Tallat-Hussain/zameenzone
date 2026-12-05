# ZAMEENZONE — Requirements Traceability Matrix

Links SRS requirements and test cases (`TC-001`..`TC-020`) to modules, source files, and automated tests.

## Test Case Mapping (TC-001 .. TC-020)

| Test ID | Scenario | Module | Primary Files | Automated Test | Status |
| --- | --- | --- | --- | --- | --- |
| TC-001 | Valid registration | `auth` | `src/modules/auth/service.ts`, `src/app/api/v1/auth/register/route.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-002 | Invalid OTP rejected | `auth` | `src/modules/auth/service.ts`, `src/app/api/v1/auth/verify-otp/route.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-003 | Incomplete property validation error | `listings` | `src/modules/listings/validators.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-004 | City and price search | `search` | `src/adapters/local/search-engine.ts`, `src/app/api/v1/search/route.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-005 | Unauthorized edit denied | `listings`, `authz` | `src/lib/authz.ts`, `src/app/api/v1/listings/[id]/route.ts` | `tests/unit/authz.test.ts`, `tests/e2e/zameenzone.spec.ts` | done |
| TC-006 | Approve listing (by different user) -> searchable | `listings` | `src/modules/listings/service.ts`, `src/lib/state-machines/listing.ts` | `tests/unit/state-machines.test.ts`, `tests/e2e/zameenzone.spec.ts` | done |
| TC-007 | Expired listing excluded from search | `listings`, `search`, `jobs` | `src/adapters/local/search-engine.ts`, `src/jobs/runner.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-008 | Malicious upload blocked/quarantined | `listings`, `adapters` | `src/adapters/local/virus-scanner.ts`, `src/app/api/v1/media/upload/route.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-009 | Duplicate payment callback processed once | `billing` | `src/modules/billing/service.ts`, `src/app/api/v1/webhooks/payments/route.ts` | `tests/unit/billing.test.ts` | done |
| TC-010 | Cross-agency access denied | `organizations`, `crm` | `src/lib/authz.ts`, `src/modules/crm/service.ts` | `tests/unit/authz.test.ts`, `tests/e2e/zameenzone.spec.ts` | done |
| TC-011 | Concurrent unit reservation (at most one active) | `projects` | `src/modules/projects/service.ts` | `tests/unit/reservation-concurrency.test.ts` | done |
| TC-012 | Revoke badge removed & logged | `verification`, `audit` | `src/modules/verification/service.ts`, `src/lib/audit.ts` | `tests/unit/verification-privacy-audit.test.ts` | done |
| TC-013 | Backup/restore & DR script verification | `ops` | `scripts/backup-db.mjs`, `docs/DR_RUNBOOK.md` | Verified CLI execution (`sha256` output) | done |
| TC-014 | Polygon search returns eligible results inside polygon | `gis`, `search` | `src/adapters/local/geo-repository.ts`, `src/app/api/v1/maps/properties/route.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-015 | Unsupported valuation returns insufficient data | `ai` | `src/modules/ai/service.ts`, `src/adapters/local/ai-provider.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-016 | SQL syntax input safely handled | `search`, `security` | `src/adapters/local/search-engine.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-017 | Excess refund rejected | `billing` | `src/modules/billing/service.ts` | `tests/unit/billing.test.ts` | done |
| TC-018 | Unauthenticated API call returns authentication error | `auth`, `api` | `src/lib/api-auth.ts` | `tests/e2e/zameenzone.spec.ts` | done |
| TC-019 | Staff without MFA denied | `auth`, `authz` | `src/lib/authz.ts`, `src/modules/auth/service.ts` | `tests/unit/authz.test.ts`, `tests/e2e/zameenzone.spec.ts` | done |
| TC-020 | Deletion under legal hold retains restricted records | `users`, `admin` | `src/modules/users/service.ts` | `tests/unit/verification-privacy-audit.test.ts` | done |
