import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getClientIpAndUa, requireAuth } from "@/lib/api-auth";
import { ChangePasswordSchema } from "@/modules/auth/validators";
import { changePassword } from "@/modules/auth/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user, sessionId } = await requireAuth();
    const { ipAddress } = await getClientIpAndUa();
    const body = await request.json();
    const input = ChangePasswordSchema.parse(body);
    const res = await changePassword(user.id, input.currentPassword, input.newPassword, sessionId, ipAddress);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
