import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getClientIpAndUa } from "@/lib/api-auth";
import { assertRateLimit } from "@/lib/rate-limit";
import { VerifyOtpSchema } from "@/modules/auth/validators";
import { verifyOtpCode } from "@/modules/auth/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { ipAddress } = await getClientIpAndUa();
    assertRateLimit({ key: `otp:${ipAddress}`, limit: 20, windowMs: 60_000 });
    const body = await request.json();
    const input = VerifyOtpSchema.parse(body);
    const result = await verifyOtpCode(input, ipAddress);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
