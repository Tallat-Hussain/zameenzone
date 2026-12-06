import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, stepUpValid } = await requireAdminAuth({ allowMfaOnboarding: true });
    const profile = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, fullName: true, mfaEnabled: true, mustEnrollMfa: true },
    });
    return ok({
      ...profile,
      roles: user.roles.map((r) => r.role),
      mfaVerified: user.mfaVerified,
      stepUpValid,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
