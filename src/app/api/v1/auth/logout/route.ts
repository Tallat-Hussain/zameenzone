import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentSessionUser, SESSION_COOKIE_NAME } from "@/lib/api-auth";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  const ctx = await getCurrentSessionUser();
  if (ctx) {
    await db.session.update({
      where: { id: ctx.sessionId },
      data: { revokedAt: new Date() },
    });
    await writeAuditLog({
      actorId: ctx.user.id,
      action: "USER_LOGOUT",
      resourceType: "Session",
      resourceId: ctx.sessionId,
    });
  }

  const res = NextResponse.json({ success: true, data: { loggedOut: true } });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
