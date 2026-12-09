import { cookies, headers } from "next/headers";
import { db } from "./db";
import { hmacSha256Hex, sha256Hex, timingSafeEqualHex } from "./crypto";
import { AppError } from "./api-response";
import { AuthAction, AuthContextUser, AuthResource, can, isStaffUser, staffMfaSatisfied } from "./authz";
import { Role } from "./constants";
import { getEnv } from "./env";
import { getAppSurface } from "./surface";

export const SESSION_COOKIE_NAME = "zz_session";
export const ADMIN_SESSION_COOKIE_NAME = "zz_admin_session";
const STEP_UP_MAX_AGE_MS = 15 * 60 * 1000;

export function signAdminSessionToken(rawToken: string): string {
  const sig = hmacSha256Hex(`admin:${rawToken}`, getEnv().ADMIN_SESSION_SECRET);
  return `${rawToken}.${sig}`;
}

export function verifySignedAdminSessionToken(cookieValue: string): string | null {
  const dot = cookieValue.lastIndexOf(".");
  if (dot <= 0) return null;
  const rawToken = cookieValue.slice(0, dot);
  const sig = cookieValue.slice(dot + 1);
  if (!rawToken || !sig) return null;
  const expected = hmacSha256Hex(`admin:${rawToken}`, getEnv().ADMIN_SESSION_SECRET);
  if (!timingSafeEqualHex(sig, expected)) return null;
  return rawToken;
}

export async function assertAdminIpAllowed(ipAddress: string): Promise<void> {
  const cfg = await db.systemConfig.findUnique({ where: { key: "admin_ip_allowlist" } }).catch(() => null);
  if (!cfg) return;
  try {
    const parsed = JSON.parse(cfg.valueJson) as { enabled?: boolean; cidrs?: string[] };
    if (!parsed.enabled || !Array.isArray(parsed.cidrs) || parsed.cidrs.length === 0) return;
    const normalized = ipAddress.replace(/^::ffff:/, "");
    const allowed = parsed.cidrs.some((entry) => {
      const clean = entry.trim().replace(/\/32$/, "");
      return clean === normalized || (entry.includes("/") && normalized.startsWith(clean.split("/")[0]?.split(".").slice(0, 3).join(".") ?? "__"));
    });
    if (!allowed) {
      throw new AppError("IP_NOT_ALLOWLISTED", "Admin access denied from this IP address", 403);
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
  }
}

async function resolveSession(rawToken: string, expectedSurface: "public" | "admin") {
  const tokenHash = sha256Hex(rawToken);
  const session = await db.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          roles: {
            where: { isActive: true },
            select: { role: true, organizationId: true },
          },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    return null;
  }
  if (session.surface !== expectedSurface) {
    return null;
  }
  if (session.user.status !== "ACTIVE" || session.user.deletedAt) {
    return null;
  }

  await db.session
    .update({
      where: { id: session.id },
      data: { lastSeenAt: new Date() },
    })
    .catch(() => {});

  return {
    sessionId: session.id,
    surface: session.surface as "public" | "admin",
    stepUpVerifiedAt: session.stepUpVerifiedAt,
    user: {
      id: session.user.id,
      email: session.user.email,
      status: session.user.status,
      roles: session.user.roles.map((r) => ({
        role: r.role as Role,
        organizationId: r.organizationId,
      })),
      mfaEnabled: session.user.mfaEnabled,
      mfaVerified: session.mfaVerified,
      verificationLevel: session.user.verificationLevel,
    } satisfies AuthContextUser,
  };
}

export async function getCurrentPublicSessionUser() {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const authHeader = headerStore.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const rawToken = bearerToken || cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;
  return resolveSession(rawToken, "public");
}

export async function getCurrentAdminSessionUser() {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const authHeader = headerStore.get("authorization");
  const bearerSigned = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const signedVal = bearerSigned || cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!signedVal) return null;
  const rawToken = verifySignedAdminSessionToken(signedVal);
  if (!rawToken) return null;
  return resolveSession(rawToken, "admin");
}

export async function getCurrentSessionUser() {
  const surface = getAppSurface();
  return surface === "admin" ? getCurrentAdminSessionUser() : getCurrentPublicSessionUser();
}

export async function requireAuth(): Promise<{ user: AuthContextUser; sessionId: string }> {
  const ctx = await getCurrentPublicSessionUser();
  if (!ctx) {
    throw new AppError("UNAUTHENTICATED", "Authentication is required", 401);
  }
  return { user: ctx.user, sessionId: ctx.sessionId };
}

export async function requireCan(
  action: AuthAction,
  resource: AuthResource = {},
): Promise<{ user: AuthContextUser; sessionId: string }> {
  const ctx = await requireAuth();
  if (!can(ctx.user, action, resource)) {
    throw new AppError("FORBIDDEN", `You are not authorized to perform ${action}`, 403);
  }
  return ctx;
}

export async function requireAdminAuth(opts: {
  allowMfaOnboarding?: boolean;
  requireStepUp?: boolean;
} = {}): Promise<{
  user: AuthContextUser;
  sessionId: string;
  stepUpValid: boolean;
}> {
  const { ipAddress } = await getClientIpAndUa();
  await assertAdminIpAllowed(ipAddress);

  const ctx = await getCurrentAdminSessionUser();
  if (!ctx) {
    throw new AppError("UNAUTHENTICATED", "Admin authentication is required", 401);
  }
  if (!isStaffUser(ctx.user)) {
    throw new AppError("FORBIDDEN", "Staff account is required for admin surface", 403);
  }
  if (!opts.allowMfaOnboarding && !staffMfaSatisfied(ctx.user)) {
    throw new AppError("MFA_REQUIRED", "Mandatory staff TOTP MFA verification is required", 403);
  }

  const stepUpValid =
    Boolean(ctx.stepUpVerifiedAt) &&
    Date.now() - ctx.stepUpVerifiedAt!.getTime() <= STEP_UP_MAX_AGE_MS;

  if (opts.requireStepUp && !stepUpValid) {
    throw new AppError(
      "STEP_UP_REQUIRED",
      "Recent MFA step-up verification is required for this sensitive action",
      403,
      { stepUpRequired: true },
    );
  }

  return { user: ctx.user, sessionId: ctx.sessionId, stepUpValid };
}

export async function requireAdminCan(
  action: AuthAction,
  resource: AuthResource = {},
  opts: { requireStepUp?: boolean } = {},
) {
  const ctx = await requireAdminAuth({ requireStepUp: opts.requireStepUp });
  if (!can(ctx.user, action, resource)) {
    throw new AppError("FORBIDDEN", `You are not authorized to perform ${action}`, 403);
  }
  return ctx;
}

export async function getClientIpAndUa(): Promise<{ ipAddress: string; userAgent: string }> {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  const ipAddress = (forwarded ? forwarded.split(",")[0]?.trim() : headerStore.get("x-real-ip")) ?? "127.0.0.1";
  const userAgent = headerStore.get("user-agent") ?? "unknown";
  return { ipAddress, userAgent };
}
