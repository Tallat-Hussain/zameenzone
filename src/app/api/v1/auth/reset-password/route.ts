import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { getClientIpAndUa } from "@/lib/api-auth";
import { db } from "@/lib/db";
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
    const body = await request.json();

    if ("code" in body && "newPassword" in body) {
      const input = PasswordResetConfirmSchema.parse(body);
      await verifyOtpCode(
        { target: input.target, purpose: "PASSWORD_RESET", code: input.code },
        ipAddress,
      );
      const user = await db.user.findFirst({
        where: { OR: [{ email: input.target.toLowerCase() }, { phone: input.target }] },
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
    const user = await db.user.findFirst({
      where: { OR: [{ email: reqInput.target.toLowerCase() }, { phone: reqInput.target }] },
    });
    if (user) {
      const isPhone = !reqInput.target.includes("@");
      await issueOtpChallenge({
        userId: user.id,
        target: reqInput.target,
        purpose: "PASSWORD_RESET",
        channel: isPhone ? "SMS" : "EMAIL",
      });
    }
    return ok({
      requested: true,
      message: "If an account exists, a password reset code has been dispatched.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
