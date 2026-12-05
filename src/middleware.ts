import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { checkRateLimit } from "./lib/rate-limit";

const intlMiddleware = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // API requests: skip next-intl locale routing, apply CSRF Origin check + rate limit
  if (pathname.startsWith("/api/")) {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
    const isWrite = ["POST", "PATCH", "PUT", "DELETE"].includes(request.method);
    const limitRes = checkRateLimit({
      key: `api:${ip}:${isWrite ? "w" : "r"}`,
      limit: isWrite ? 120 : 300,
      windowMs: 60_000,
    });

    if (!limitRes.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "RATE_LIMITED", message: "Too many API requests" },
        },
        { status: 429 },
      );
    }

    // CSRF defense-in-depth on state-changing requests (skip HMAC-signed webhooks)
    if (isWrite && !pathname.startsWith("/api/v1/webhooks/")) {
      const origin = request.headers.get("origin");
      const host = request.headers.get("host");
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host) {
            return NextResponse.json(
              {
                success: false,
                error: { code: "CSRF_ORIGIN_MISMATCH", message: "Cross-origin write rejected" },
              },
              { status: 403 },
            );
          }
        } catch {
          return NextResponse.json(
            {
              success: false,
              error: { code: "CSRF_INVALID_ORIGIN", message: "Invalid Origin header" },
            },
            { status: 403 },
          );
        }
      }
    }

    return NextResponse.next();
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: ["/((?!_next|_vercel|.*\\..*).*)"],
};
