import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { assertAdminIpAllowed, getClientIpAndUa } from "@/lib/api-auth";
import { assertRateLimitDistributed } from "@/lib/rate-limit";
import { SetPasswordFromTokenSchema } from "@/modules/auth/validators";
import { setPasswordFromToken } from "@/modules/auth/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { ipAddress } = await getClientIpAndUa();
    await assertAdminIpAllowed(ipAddress);
    await assertRateLimitDistributed({ key: `admin:setpw:${ipAddress}`, limit: 10, windowMs: 60_000 });
    const body = await request.json();
    const input = SetPasswordFromTokenSchema.parse(body);
    const res = await setPasswordFromToken(input, ipAddress);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
