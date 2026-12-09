import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { getClientIpAndUa, SESSION_COOKIE_NAME } from "@/lib/api-auth";
import { assertRateLimitDistributed } from "@/lib/rate-limit";
import { LoginSchema } from "@/modules/auth/validators";
import { loginUser } from "@/modules/auth/service";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const meta = await getClientIpAndUa();
    await assertRateLimitDistributed({ key: `login:${meta.ipAddress}`, limit: 25, windowMs: 60_000 });
    const body = await request.json();
    const input = LoginSchema.parse(body);
    const result = await loginUser(input, meta);

    const response = NextResponse.json({
      success: true,
      data: {
        user: result.user,
        sessionId: result.sessionId,
        suspicious: result.suspicious,
        expiresAt: result.expiresAt,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: getEnv().NODE_ENV === "production",
      path: "/",
      expires: result.expiresAt,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
