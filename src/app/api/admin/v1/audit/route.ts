import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { verifyAuditChain } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireAdminCan("admin:audit_read");
    const action = request.nextUrl.searchParams.get("action") ?? undefined;
    const [logs, chain] = await Promise.all([
      db.auditLog.findMany({
        where: action ? { action: { contains: action, mode: "insensitive" } } : undefined,
        orderBy: { seq: "desc" },
        take: 100,
      }),
      verifyAuditChain(),
    ]);
    return ok({ logs, chain });
  } catch (err) {
    return handleApiError(err);
  }
}
