import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { MfaActionSchema } from "@/modules/auth/validators";
import { setupOrToggleMfa } from "@/modules/auth/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user, sessionId } = await requireAdminAuth({ allowMfaOnboarding: true });
    const body = await request.json();
    const input = MfaActionSchema.parse(body);
    const result = await setupOrToggleMfa(user.id, input.action, input.code, sessionId);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
