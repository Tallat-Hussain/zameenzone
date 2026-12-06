import { ok } from "@/lib/api-response";
import { getCurrentPublicSessionUser } from "@/lib/api-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const ctx = await getCurrentPublicSessionUser().catch(() => null);
  if (!ctx) {
    return ok({ authenticated: false, user: null });
  }
  return ok({
    authenticated: true,
    user: {
      id: ctx.user.id,
      email: ctx.user.email,
      roles: ctx.user.roles,
      verificationLevel: ctx.user.verificationLevel,
      mfaEnabled: ctx.user.mfaEnabled,
    },
  });
}
