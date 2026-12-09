import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ADMIN_SESSION_COOKIE_NAME, getCurrentAdminSessionUser } from "@/lib/api-auth";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  const ctx = await getCurrentAdminSessionUser().catch(() => null);
  if (ctx) {
    await db.session.update({
      where: { id: ctx.sessionId },
      data: { revokedAt: new Date() },
    });
    await writeAuditLog({
      actorId: ctx.user.id,
      action: "ADMIN_LOGOUT",
      resourceType: "Session",
      resourceId: ctx.sessionId,
    });
  }

  const res = NextResponse.json({ success: true, data: { loggedOut: true } });
  res.cookies.delete(ADMIN_SESSION_COOKIE_NAME);
  return res;
}
