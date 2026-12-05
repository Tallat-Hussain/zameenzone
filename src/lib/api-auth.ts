import { cookies, headers } from "next/headers";
import { db } from "./db";
import { sha256Hex } from "./crypto";
import { AppError } from "./api-response";
import { AuthAction, AuthContextUser, AuthResource, can } from "./authz";
import { Role } from "./constants";

export const SESSION_COOKIE_NAME = "zz_session";

export async function getCurrentSessionUser(): Promise<{
  user: AuthContextUser;
  sessionId: string;
} | null> {
  const cookieStore = await cookies();
  const headerStore = await headers();

  const authHeader = headerStore.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const rawToken = bearerToken || cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!rawToken) return null;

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
  if (session.user.status !== "ACTIVE" || session.user.deletedAt) {
    return null;
  }

  // Update lastSeenAt opportunistically
  await db.session
    .update({
      where: { id: session.id },
      data: { lastSeenAt: new Date() },
    })
    .catch(() => {});

  return {
    sessionId: session.id,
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
    },
  };
}

export async function requireAuth(): Promise<{ user: AuthContextUser; sessionId: string }> {
  const ctx = await getCurrentSessionUser();
  if (!ctx) {
    throw new AppError("UNAUTHENTICATED", "Authentication is required", 401);
  }
  return ctx;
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

export async function getClientIpAndUa(): Promise<{ ipAddress: string; userAgent: string }> {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  const ipAddress = (forwarded ? forwarded.split(",")[0]?.trim() : headerStore.get("x-real-ip")) ?? "127.0.0.1";
  const userAgent = headerStore.get("user-agent") ?? "unknown";
  return { ipAddress, userAgent };
}
