import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { getClientIpAndUa } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { getEnv, resolveEmailProviderConfig } from "@/lib/env";
import { assertRateLimitDistributed } from "@/lib/rate-limit";
import {
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
} from "@/modules/auth/validators";
import { hashPassword, issueOtpChallenge, verifyOtpCode } from "@/modules/auth/service";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { ipAddress } = await getClientIpAndUa();
    await assertRateLimitDistributed({ key: `reset:ip:${ipAddress}`, limit: 15, windowMs: 60_000 });
    const body = await request.json();

    if ("code" in body && "newPassword" in body) {
      const input = PasswordResetConfirmSchema.parse(body);
      const normalized = input.target.trim().toLowerCase();
      await verifyOtpCode(
        { target: input.target, purpose: "PASSWORD_RESET", code: input.code },
        ipAddress,
      );
      const user = await db.user.findFirst({
        where: { OR: [{ email: normalized }, { phone: input.target.trim() }], deletedAt: null },
      });
      if (!user) throw new AppError("NOT_FOUND", "Account not found", 404);

      const passwordHash = await hashPassword(input.newPassword);
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { passwordHash } }),
        db.session.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date() } }),
      ]);
      await writeAuditLog({
        actorId: user.id,
        action: "PASSWORD_RESET_COMPLETED",
        resourceType: "User",
        resourceId: user.id,
        ipAddress,
      });
      return ok({ reset: true });
    }

    const reqInput = PasswordResetRequestSchema.parse(body);
    const normalized = reqInput.target.trim().toLowerCase();
    const isPhone = !reqInput.target.includes("@");

    if (!isPhone) {
      const resolved = resolveEmailProviderConfig(getEnv());
      if (!resolved.ok) {
        throw new AppError(resolved.code, resolved.message, 503);
      }
    }

    await assertRateLimitDistributed({
      key: `reset:target:${normalized}`,
      limit: 5,
      windowMs: 300_000,
    });

    const user = await db.user.findFirst({
      where: { OR: [{ email: normalized }, { phone: reqInput.target.trim() }], deletedAt: null },
    });
    if (user) {
      await issueOtpChallenge({
        userId: user.id,
        target: isPhone ? reqInput.target.trim() : user.email,
        purpose: "PASSWORD_RESET",
        channel: isPhone ? "SMS" : "EMAIL",
      });
    }
    return ok({
      requested: true,
      cooldownSeconds: 60,
      message: "If an account exists, a password reset code has been dispatched.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
