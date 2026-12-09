import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import {
  ADMIN_SESSION_COOKIE_NAME,
  assertAdminIpAllowed,
  getClientIpAndUa,
  signAdminSessionToken,
} from "@/lib/api-auth";
import { assertRateLimitDistributed } from "@/lib/rate-limit";
import { LoginSchema } from "@/modules/auth/validators";
import { loginUser } from "@/modules/auth/service";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const meta = await getClientIpAndUa();
    await assertAdminIpAllowed(meta.ipAddress);
    await assertRateLimitDistributed({
      key: `admin:login:${meta.ipAddress}`,
      limit: 10,
      windowMs: 60_000,
    });

    const body = await request.json();
    const input = LoginSchema.parse(body);
    const result = await loginUser(input, { ...meta, surface: "admin" });

    const signedCookieValue = signAdminSessionToken(result.token);
    const response = NextResponse.json({
      success: true,
      data: {
        user: result.user,
        sessionId: result.sessionId,
        suspicious: result.suspicious,
        mfaEnrollmentRequired: result.mfaEnrollmentRequired,
        expiresAt: result.expiresAt,
      },
    });

    response.cookies.set(ADMIN_SESSION_COOKIE_NAME, signedCookieValue, {
      httpOnly: true,
      sameSite: "strict",
      secure: getEnv().NODE_ENV === "production",
      path: "/",
      expires: result.expiresAt,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
