import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import {
  getAppSurface,
  isAdminApiPath,
  isAdminUiPath,
  isCronApiPath,
  isLegacyPublicAdminApiPath,
  isPublicApiPath,
  isSharedAuthPath,
} from "./lib/surface";

const intlMiddleware = createMiddleware(routing);

function json404() {
  return NextResponse.json(
    { success: false, error: { code: "NOT_FOUND", message: "Not found" } },
    { status: 404 },
  );
}

function validateSameOrigin(request: NextRequest): NextResponse | null {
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
  return null;
}

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const surface = getAppSurface();
  const isWrite = ["POST", "PATCH", "PUT", "DELETE"].includes(request.method);

  // Legacy /api/v1/admin/* is permanently disabled on all surfaces
  if (isLegacyPublicAdminApiPath(pathname)) {
    return json404();
  }

  // Disable dev outbox in production or when ENABLE_DEV_OUTBOX !== "true"
  if (
    (pathname === "/api/v1/dev/outbox" || /^\/(en|ur)\/dev\/outbox(\/.*)?$/.test(pathname)) &&
    (process.env.NODE_ENV !== "development" || process.env.ENABLE_DEV_OUTBOX !== "true")
  ) {
    return pathname.startsWith("/api/") ? json404() : new NextResponse("Not Found", { status: 404 });
  }

  // Cron route is allowed on public/worker deployments and validated by CRON_SECRET inside the route
  if (isCronApiPath(pathname)) {
    return NextResponse.next();
  }

  // Surface isolation: public deployment vs admin deployment
  if (surface === "public") {
    if (isAdminApiPath(pathname)) {
      return json404();
    }
    if (isAdminUiPath(pathname)) {
      return new NextResponse("Not Found", { status: 404 });
    }
  } else {
    // Admin surface: block public APIs and public UI routes
    if (isPublicApiPath(pathname)) {
      return json404();
    }
    if (pathname === "/") {
      return NextResponse.redirect(new URL("/en/admin/login", request.url));
    }
    if (!isAdminApiPath(pathname) && !isAdminUiPath(pathname) && !isSharedAuthPath(pathname)) {
      return new NextResponse("Not Found", { status: 404 });
    }
  }

  // API requests: skip next-intl locale routing, enforce CSRF protections
  if (pathname.startsWith("/api/")) {
    if (isWrite && !pathname.startsWith("/api/v1/webhooks/")) {
      const originError = validateSameOrigin(request);
      if (originError) return originError;

      // Admin APIs require explicit custom CSRF header in addition to Origin match
      if (isAdminApiPath(pathname)) {
        const csrfHeader = request.headers.get("x-admin-csrf");
        if (csrfHeader !== "1") {
          return NextResponse.json(
            {
              success: false,
              error: { code: "CSRF_HEADER_REQUIRED", message: "Missing X-Admin-CSRF header" },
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
