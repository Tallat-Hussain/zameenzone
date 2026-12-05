# ZAMEENZONE Backup & Disaster Recovery Runbook (DR-001..DR-010, TC-013)

## Automated Backup Procedure
Run `node scripts/backup-db.mjs` (or configure cron/CI) to create a timestamped snapshot in `storage/backups/` with a SHA-256 integrity checksum (`.sha256`).

In PostgreSQL production (`docker-compose.yml`), configure continuous WAL archiving (`archive_mode = on`) for RPO <= 15 minutes and daily encrypted `pg_dump` snapshots replicated to geographically separate object storage.

## Restore Verification Drill (TC-013)
1. Stop application writes or enter maintenance mode.
2. Verify backup checksum: `sha256sum -c <backup>.sha256`.
3. Restore database snapshot (`cp <backup>.db prisma/dev.db` locally or `pg_restore` in PostgreSQL).
4. Run `npm run health` / `GET /api/v1/health` and verify `auditChainValid === true`.
