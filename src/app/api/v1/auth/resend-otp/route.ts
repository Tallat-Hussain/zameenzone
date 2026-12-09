import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getClientIpAndUa } from "@/lib/api-auth";
import { assertRateLimitDistributed } from "@/lib/rate-limit";
import { ResendOtpSchema } from "@/modules/auth/validators";
import { resendOtpChallenge } from "@/modules/auth/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { ipAddress } = await getClientIpAndUa();
    await assertRateLimitDistributed({ key: `resend:ip:${ipAddress}`, limit: 15, windowMs: 60_000 });
    const body = await request.json();
    const input = ResendOtpSchema.parse(body);
    await assertRateLimitDistributed({
      key: `resend:target:${input.target.trim().toLowerCase()}:${input.purpose}`,
      limit: 5,
      windowMs: 300_000,
    });
    const result = await resendOtpChallenge(input, ipAddress);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
