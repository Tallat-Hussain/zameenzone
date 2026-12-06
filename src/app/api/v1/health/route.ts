import { db } from "@/lib/db";
import { ok, fail } from "@/lib/api-response";
import { verifyAuditChain } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const start = Date.now();
    await db.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - start;

    const [listingCount, userCount, lastJob, auditIntegrity] = await Promise.all([
      db.listing.count(),
      db.user.count(),
      db.jobRun.findFirst({ orderBy: { ranAt: "desc" } }),
      verifyAuditChain(),
    ]);

    return ok({
      status: "ok",
      timestamp: new Date().toISOString(),
      dbLatencyMs,
      counts: { listings: listingCount, users: userCount },
      lastJobRun: lastJob,
      auditChainValid: auditIntegrity.valid,
      auditCheckedCount: auditIntegrity.checkedCount,
    });
  } catch (err) {
    return fail("HEALTH_CHECK_FAILED", err instanceof Error ? err.message : "Database unavailable", 503);
  }
}
