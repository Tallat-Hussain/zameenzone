import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, sessionId } = await requireAuth();
    const [sessions, loginHistory] = await Promise.all([
      db.session.findMany({
        where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { lastSeenAt: "desc" },
        select: {
          id: true,
          ipAddress: true,
          deviceLabel: true,
          suspicious: true,
          mfaVerified: true,
          createdAt: true,
          lastSeenAt: true,
        },
      }),
      db.loginHistory.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    return ok({ currentSessionId: sessionId, sessions, loginHistory });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const targetSessionId = request.nextUrl.searchParams.get("sessionId");
    if (!targetSessionId) {
      throw new AppError("VALIDATION_ERROR", "sessionId query parameter is required", 400);
    }

    const target = await db.session.findUnique({ where: { id: targetSessionId } });
    if (!target || target.userId !== user.id) {
      throw new AppError("NOT_FOUND", "Session not found", 404);
    }

    await db.session.update({
      where: { id: targetSessionId },
      data: { revokedAt: new Date() },
    });

    await writeAuditLog({
      actorId: user.id,
      action: "SESSION_TERMINATED",
      resourceType: "Session",
      resourceId: targetSessionId,
    });

    return ok({ terminated: true, sessionId: targetSessionId });
  } catch (err) {
    return handleApiError(err);
  }
}
