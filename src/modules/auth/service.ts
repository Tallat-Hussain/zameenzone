import bcrypt from "bcryptjs";
import crypto from "crypto";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import {
  decryptSensitive,
  encryptSensitive,
  generateOpaqueToken,
  sha256Hex,
} from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { getAdapters } from "@/adapters/registry";
import { Role, STAFF_ROLES } from "@/lib/constants";
import { getEnv, resolveEmailProviderConfig } from "@/lib/env";
import { logError, logWarn } from "@/lib/logger";

const PUBLIC_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_FAILED_DISPATCH_ATTEMPTS = 99;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    if (hash.startsWith("$2")) {
      return await bcrypt.compare(plain, hash);
    }
    return false;
  } catch {
    return false;
  }
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

export async function issueOtpChallenge(params: {
  userId?: string;
  target: string;
  purpose: "REGISTER_EMAIL" | "REGISTER_PHONE" | "PASSWORD_RESET" | "ACCOUNT_RECOVERY";
  channel: "EMAIL" | "SMS";
}) {
  const target = params.channel === "EMAIL" ? params.target.trim().toLowerCase() : params.target.trim();
  const latest = await db.otpChallenge.findFirst({
    where: {
      target,
      purpose: params.purpose,
      attempts: { lt: OTP_FAILED_DISPATCH_ATTEMPTS },
    },
    orderBy: { createdAt: "desc" },
  });

  if (latest) {
    const elapsedMs = Date.now() - latest.createdAt.getTime();
    if (elapsedMs < OTP_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000));
      throw new AppError(
        "OTP_COOLDOWN",
        `Please wait ${retryAfterSeconds} seconds before requesting another verification code.`,
        429,
        { retryAfterSeconds },
      );
    }
  }

  const code = generateSixDigitOtp();
  const codeHash = sha256Hex(`${target}:${params.purpose}:${code}`);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  const challenge = await db.otpChallenge.create({
    data: {
      userId: params.userId,
      target,
      purpose: params.purpose,
      codeHash,
      expiresAt,
    },
  });

  const adapters = getAdapters();
  try {
    if (params.channel === "EMAIL") {
      await adapters.emailSender.send({
        to: target,
        subject: `ZAMEENZONE Verification Code (${params.purpose})`,
        text: `Your ZAMEENZONE verification code is: ${code}\nThis code expires in 15 minutes.`,
        meta: { purpose: params.purpose },
      });
    } else {
      await adapters.smsSender.send({
        to: target,
        body: `ZAMEENZONE OTP (${params.purpose}): ${code}. Valid for 15 minutes.`,
        channel: "SMS",
        meta: { purpose: params.purpose },
      });
    }
  } catch (err) {
    await db.otpChallenge
      .update({
        where: { id: challenge.id },
        data: { consumedAt: new Date(), attempts: OTP_FAILED_DISPATCH_ATTEMPTS },
      })
      .catch((cleanupErr) => {
        logError("auth.otp.cleanup_failed", cleanupErr, { challengeId: challenge.id });
      });
    logError("auth.otp.dispatch_failed", err, {
      purpose: params.purpose,
      channel: params.channel,
      challengeId: challenge.id,
    });
    throw err;
  }

  // Invalidate any older unconsumed challenges for the same target & purpose
  await db.otpChallenge.updateMany({
    where: {
      target,
      purpose: params.purpose,
      id: { not: challenge.id },
      consumedAt: null,
    },
    data: { consumedAt: new Date() },
  });

  return { expiresAt, cooldownSeconds: Math.ceil(OTP_COOLDOWN_MS / 1000) };
}

export async function resendOtpChallenge(
  input: {
    target: string;
    purpose: "REGISTER_EMAIL" | "REGISTER_PHONE" | "PASSWORD_RESET" | "ACCOUNT_RECOVERY";
  },
  ipAddress: string,
) {
  const isEmailTarget = input.target.includes("@") || input.purpose === "REGISTER_EMAIL";
  const target = isEmailTarget ? input.target.trim().toLowerCase() : input.target.trim();

  if (input.purpose === "REGISTER_EMAIL") {
    const user = await db.user.findUnique({ where: { email: target } });
    if (!user || user.deletedAt) {
      throw new AppError("ACCOUNT_NOT_FOUND", "No registered account found for this email address.", 404);
    }
    if (user.emailVerified) {
      throw new AppError("ALREADY_VERIFIED", "This email address is already verified. Please sign in.", 400);
    }
    const issued = await issueOtpChallenge({
      userId: user.id,
      target: user.email,
      purpose: "REGISTER_EMAIL",
      channel: "EMAIL",
    });
    await writeAuditLog({
      actorId: user.id,
      action: "OTP_RESENT",
      resourceType: "OtpChallenge",
      resourceId: user.id,
      payload: { purpose: input.purpose },
      ipAddress,
    });
    return { sent: true, ...issued };
  }

  if (input.purpose === "REGISTER_PHONE") {
    const user = await db.user.findUnique({ where: { phone: target } });
    if (!user || user.deletedAt) {
      throw new AppError("ACCOUNT_NOT_FOUND", "No registered account found for this mobile number.", 404);
    }
    if (user.phoneVerified) {
      throw new AppError("ALREADY_VERIFIED", "This mobile number is already verified.", 400);
    }
    const issued = await issueOtpChallenge({
      userId: user.id,
      target,
      purpose: "REGISTER_PHONE",
      channel: "SMS",
    });
    return { sent: true, ...issued };
  }

  // PASSWORD_RESET / ACCOUNT_RECOVERY
  if (isEmailTarget) {
    const resolved = resolveEmailProviderConfig(getEnv());
    if (!resolved.ok) {
      throw new AppError(resolved.code, resolved.message, 503);
    }
  }
  const user = await db.user.findFirst({
    where: { OR: [{ email: target }, { phone: target }], deletedAt: null },
  });
  if (user) {
    const issued = await issueOtpChallenge({
      userId: user.id,
      target: isEmailTarget ? user.email : target,
      purpose: input.purpose,
      channel: isEmailTarget ? "EMAIL" : "SMS",
    });
    await writeAuditLog({
      actorId: user.id,
      action: "OTP_RESENT",
      resourceType: "OtpChallenge",
      resourceId: user.id,
      payload: { purpose: input.purpose },
      ipAddress,
    });
    return { sent: true, ...issued };
  }
  return { sent: true, cooldownSeconds: Math.ceil(OTP_COOLDOWN_MS / 1000) };
}

export async function registerUser(
  input: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    role: "CUSTOMER" | "AGENT" | "AGENCY_OWNER" | "DEVELOPER" | "SOCIETY_REP";
    organizationName?: string;
    city?: string;
  },
  meta: { ipAddress: string; userAgent: string },
) {
  const email = input.email.trim().toLowerCase();
  const existingEmail = await db.user.findUnique({ where: { email } });
  if (existingEmail) {
    throw new AppError("EMAIL_EXISTS", "An account with this email already exists", 409);
  }
  if (input.phone) {
    const existingPhone = await db.user.findUnique({ where: { phone: input.phone } });
    if (existingPhone) {
      throw new AppError("PHONE_EXISTS", "An account with this phone already exists", 409);
    }
  }

  const passwordHash = await hashPassword(input.password);

  const created = await db.$transaction(async (tx) => {
    let organizationId: string | null = null;
    if (input.role !== "CUSTOMER") {
      const orgType =
        input.role === "DEVELOPER" ? "DEVELOPER" : input.role === "SOCIETY_REP" ? "SOCIETY" : "AGENCY";
      const orgName = input.organizationName?.trim() || `${input.fullName} ${orgType}`;
      const slug = `${orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;
      const org = await tx.organization.create({
        data: {
          type: orgType,
          name: orgName,
          slug,
          city: input.city ?? "Sahiwal",
          email: input.email,
          phone: input.phone ?? null,
        },
      });
      organizationId = org.id;
    }

    const user = await tx.user.create({
      data: {
        email,
        phone: input.phone ?? null,
        passwordHash,
        fullName: input.fullName,
        verificationLevel: 1,
        profile: { create: { city: input.city ?? "Sahiwal" } },
        preferences: { create: { locale: "en", marlaSqFt: 225 } },
        consents: {
          createMany: {
            data: [
              { consentType: "TERMS", granted: true, version: "1.0-draft", ipAddress: meta.ipAddress },
              { consentType: "PRIVACY", granted: true, version: "1.0-draft", ipAddress: meta.ipAddress },
            ],
          },
        },
        roles: {
          create: {
            role: input.role,
            organizationId,
          },
        },
        ...(organizationId
          ? {
              orgMemberships: {
                create: {
                  organizationId,
                  roleInOrg: "OWNER",
                },
              },
            }
          : {}),
      },
    });

    return { user, organizationId };
  });

  try {
    await issueOtpChallenge({
      userId: created.user.id,
      target: created.user.email,
      purpose: "REGISTER_EMAIL",
      channel: "EMAIL",
    });
  } catch (err) {
    // Roll back unverified account and org so user is never locked out by EMAIL_EXISTS after a failed send
    await db
      .$transaction(async (tx) => {
        await tx.user.delete({ where: { id: created.user.id } });
        if (created.organizationId) {
          await tx.organization.delete({ where: { id: created.organizationId } });
        }
      })
      .catch((rollbackErr) => {
        logError("auth.register.rollback_failed", rollbackErr, {
          userId: created.user.id,
          organizationId: created.organizationId,
        });
      });
    throw err;
  }

  // Only issue SMS OTP when feature flag sms_otp_enabled is true (or dev outbox enabled)
  if (created.user.phone) {
    const smsFlag = await db.featureFlag.findUnique({ where: { key: "sms_otp_enabled" } }).catch(() => null);
    const env = getEnv();
    if (smsFlag?.enabled || (env.NODE_ENV === "development" && env.ENABLE_DEV_OUTBOX)) {
      await issueOtpChallenge({
        userId: created.user.id,
        target: created.user.phone,
        purpose: "REGISTER_PHONE",
        channel: "SMS",
      });
    }
  }

  await writeAuditLog({
    actorId: created.user.id,
    actorRole: input.role,
    action: "USER_REGISTERED",
    resourceType: "User",
    resourceId: created.user.id,
    payload: { email: created.user.email, role: input.role },
    ipAddress: meta.ipAddress,
  });

  return {
    userId: created.user.id,
    email: created.user.email,
    phone: created.user.phone,
    verificationRequired: true,
    message: "Verification code sent to your email address.",
  };
}

export async function verifyOtpCode(
  input: {
    target: string;
    purpose: "REGISTER_EMAIL" | "REGISTER_PHONE" | "PASSWORD_RESET" | "ACCOUNT_RECOVERY";
    code: string;
  },
  ipAddress: string,
) {
  const target = input.target.includes("@") ? input.target.trim().toLowerCase() : input.target.trim();
  const challenge = await db.otpChallenge.findFirst({
    where: {
      target,
      purpose: input.purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
      attempts: { lt: OTP_FAILED_DISPATCH_ATTEMPTS },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) {
    throw new AppError("OTP_INVALID_OR_EXPIRED", "OTP is invalid or expired", 400);
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    throw new AppError("OTP_MAX_ATTEMPTS", "Maximum OTP verification attempts exceeded. Please request a new code.", 429);
  }

  const candidateHash = sha256Hex(`${target}:${input.purpose}:${input.code}`);
  if (candidateHash !== challenge.codeHash) {
    await db.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError("OTP_MISMATCH", "Invalid OTP code", 400);
  }

  await db.$transaction(async (tx) => {
    await tx.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    if (challenge.userId && (input.purpose === "REGISTER_EMAIL" || input.purpose === "REGISTER_PHONE")) {
      const user = await tx.user.findUnique({ where: { id: challenge.userId } });
      if (user) {
        const emailVerified = input.purpose === "REGISTER_EMAIL" ? true : user.emailVerified;
        const phoneVerified = input.purpose === "REGISTER_PHONE" ? true : user.phoneVerified;
        const nextLevel =
          emailVerified && (phoneVerified || !user.phone)
            ? Math.max(user.verificationLevel, 2)
            : user.verificationLevel;

        await tx.user.update({
          where: { id: user.id },
          data: { emailVerified, phoneVerified, verificationLevel: nextLevel },
        });
      }
    }
  });

  await writeAuditLog({
    actorId: challenge.userId,
    action: "OTP_VERIFIED",
    resourceType: "OtpChallenge",
    resourceId: challenge.id,
    payload: { purpose: input.purpose },
    ipAddress,
  });

  return { verified: true, purpose: input.purpose };
}

export async function loginUser(
  input: { identifier: string; password: string; totpCode?: string },
  meta: { ipAddress: string; userAgent: string; surface?: "public" | "admin" },
) {
  const surface = meta.surface ?? "public";
  const normalized = input.identifier.trim().toLowerCase();
  const user = await db.user.findFirst({
    where: {
      OR: [{ email: normalized }, { phone: input.identifier.trim() }],
      deletedAt: null,
    },
    include: { roles: { where: { isActive: true } } },
  });

  if (!user) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email/phone or password", 401);
  }
  if (user.status !== "ACTIVE") {
    throw new AppError("ACCOUNT_SUSPENDED", "This account is suspended or inactive", 403);
  }
  if (user.mustChangePassword) {
    throw new AppError(
      "PASSWORD_SETUP_REQUIRED",
      "Please complete your password setup using the link sent to your email.",
      403,
    );
  }

  const validPw = await verifyPassword(user.passwordHash, input.password);
  if (!validPw) {
    await db.loginHistory.create({
      data: {
        userId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        success: false,
        reason: "Bad password",
      },
    });
    throw new AppError("INVALID_CREDENTIALS", "Invalid email/phone or password", 401);
  }
  if (!user.emailVerified && surface === "public") {
    throw new AppError(
      "EMAIL_NOT_VERIFIED",
      "Please verify your email address with the 6-digit OTP code before signing in.",
      403,
      { email: user.email, verificationRequired: true },
    );
  }

  const isStaff = user.roles.some((r) => STAFF_ROLES.includes(r.role as Role));
  if (surface === "admin" && !isStaff) {
    throw new AppError("FORBIDDEN", "Staff credentials are required for the admin surface", 403);
  }

  const env = getEnv();
  const skipStaffMfa = env.DEV_SKIP_STAFF_MFA && env.NODE_ENV !== "production";

  let mfaVerified = false;
  let mfaEnrollmentRequired = false;

  if (user.mfaEnabled) {
    if (!input.totpCode) {
      throw new AppError("MFA_REQUIRED", "TOTP verification code is required", 403, { mfaRequired: true });
    }
    const secret = decryptSensitive(user.mfaSecretEncrypted!);
    const okTotp = authenticator.check(input.totpCode, secret);
    if (!okTotp) {
      await db.loginHistory.create({
        data: {
          userId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          success: false,
          reason: "Invalid TOTP",
        },
      });
      throw new AppError("INVALID_MFA_CODE", "Invalid authenticator code", 401);
    }
    mfaVerified = true;
  } else if (isStaff && !skipStaffMfa) {
    if (user.mustEnrollMfa) {
      // Allow creating a restricted onboarding session (mfaVerified = false) so user can enroll MFA immediately;
      // can() continues to deny all staff/admin actions until MFA enrollment is completed.
      mfaEnrollmentRequired = true;
    } else {
      throw new AppError(
        "STAFF_MFA_REQUIRED",
        "Staff accounts require MFA setup before signing in",
        403,
      );
    }
  }

  const priorSuccess = await db.loginHistory.findMany({
    where: { userId: user.id, success: true },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  const suspicious =
    priorSuccess.length > 0 &&
    !priorSuccess.some((h) => h.ipAddress === meta.ipAddress && h.userAgent === meta.userAgent);

  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const ttlMs = surface === "admin" ? ADMIN_SESSION_TTL_MS : PUBLIC_SESSION_TTL_MS;
  const expiresAt = new Date(Date.now() + ttlMs);

  const session = await db.session.create({
    data: {
      userId: user.id,
      tokenHash,
      surface,
      mfaVerified,
      stepUpVerifiedAt: mfaVerified ? new Date() : null,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      deviceLabel: meta.userAgent.slice(0, 60),
      suspicious,
      expiresAt,
    },
  });

  await db.loginHistory.create({
    data: {
      userId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      success: true,
      suspicious,
      reason: suspicious ? "New device or IP detected" : "Normal login",
    },
  });

  if (suspicious) {
    await db.notification.create({
      data: {
        userId: user.id,
        type: "SECURITY",
        title: "New device sign-in detected",
        body: `Sign-in from IP ${meta.ipAddress} (${meta.userAgent.slice(0, 40)}). Review sessions if this wasn't you.`,
        linkUrl: "/dashboard",
      },
    });
    await getAdapters()
      .emailSender.send({
        to: user.email,
        subject: "ZAMEENZONE Security Alert: New Sign-In",
        text: `A sign-in to your account occurred from ${meta.ipAddress}. If this was not you, terminate the session from Dashboard > Security.`,
        meta: { purpose: "SECURITY_ALERT" },
      })
      .catch((err) => {
        logWarn("auth.security_alert_email_failed", {
          userId: user.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });
  }

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.roles[0]?.role ?? "CUSTOMER",
    action: "USER_LOGIN",
    resourceType: "Session",
    resourceId: session.id,
    payload: { suspicious, mfaVerified, surface, mfaEnrollmentRequired },
    ipAddress: meta.ipAddress,
  });

  return {
    token: rawToken,
    sessionId: session.id,
    surface,
    expiresAt,
    suspicious,
    mfaEnrollmentRequired,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.roles.map((r) => ({ role: r.role, organizationId: r.organizationId })),
      mfaEnabled: user.mfaEnabled,
      mustEnrollMfa: user.mustEnrollMfa,
      verificationLevel: user.verificationLevel,
    },
  };
}

export async function setupOrToggleMfa(
  userId: string,
  action: "INIT_SETUP" | "CONFIRM_ENABLE" | "DISABLE" | "STEP_UP",
  code?: string,
  sessionId?: string,
) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { roles: true } });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);

  if (action === "INIT_SETUP") {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, "ZAMEENZONE", secret);
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl).catch(() => null);
    await db.user.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: encryptSensitive(secret) },
    });
    return { secret, otpauthUrl, qrDataUrl };
  }

  if (action === "CONFIRM_ENABLE") {
    if (!user.mfaSecretEncrypted || !code) {
      throw new AppError("MFA_SETUP_REQUIRED", "Initialize MFA setup and provide code", 400);
    }
    const secret = decryptSensitive(user.mfaSecretEncrypted);
    if (!authenticator.check(code, secret)) {
      throw new AppError("INVALID_MFA_CODE", "Invalid verification code", 400);
    }
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { mfaEnabled: true, mustEnrollMfa: false },
      });
      if (sessionId) {
        await tx.session.update({
          where: { id: sessionId },
          data: { mfaVerified: true, stepUpVerifiedAt: new Date() },
        });
      }
    });
    await writeAuditLog({
      actorId: userId,
      action: "MFA_ENABLED",
      resourceType: "User",
      resourceId: userId,
    });
    return { mfaEnabled: true };
  }

  if (action === "STEP_UP") {
    if (!user.mfaEnabled || !user.mfaSecretEncrypted || !code) {
      throw new AppError("MFA_REQUIRED", "Valid TOTP code is required for step-up", 400);
    }
    const secret = decryptSensitive(user.mfaSecretEncrypted);
    if (!authenticator.check(code, secret)) {
      throw new AppError("INVALID_MFA_CODE", "Invalid authenticator code", 401);
    }
    if (sessionId) {
      await db.session.update({
        where: { id: sessionId },
        data: { mfaVerified: true, stepUpVerifiedAt: new Date() },
      });
    }
    await writeAuditLog({
      actorId: userId,
      action: "MFA_STEP_UP_VERIFIED",
      resourceType: "Session",
      resourceId: sessionId ?? userId,
    });
    return { stepUpVerified: true };
  }

  // DISABLE
  const isStaff = user.roles.some((r) => STAFF_ROLES.includes(r.role as Role));
  if (isStaff) {
    throw new AppError("STAFF_MFA_MANDATORY", "Staff accounts cannot disable MFA", 403);
  }
  await db.user.update({ where: { id: userId }, data: { mfaEnabled: false, mfaSecretEncrypted: null } });
  return { mfaEnabled: false };
}

export async function setPasswordFromToken(
  input: { token: string; newPassword: string },
  ipAddress: string,
) {
  const tokenHash = sha256Hex(input.token);
  const setupToken = await db.passwordSetupToken.findUnique({ where: { tokenHash } });
  if (!setupToken || setupToken.consumedAt || setupToken.expiresAt <= new Date()) {
    throw new AppError("INVALID_OR_EXPIRED_TOKEN", "Setup link is invalid or has expired", 400);
  }

  const user = await db.user.findUnique({
    where: { id: setupToken.userId },
    include: { roles: { where: { isActive: true } } },
  });
  if (!user || user.status !== "ACTIVE") {
    throw new AppError("NOT_FOUND", "Account not found", 404);
  }

  const passwordHash = await hashPassword(input.newPassword);

  await db.$transaction(async (tx) => {
    await tx.passwordSetupToken.update({
      where: { id: setupToken.id },
      data: { consumedAt: new Date() },
    });
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        emailVerified: true,
        verificationLevel: Math.max(user.verificationLevel, 2),
      },
    });
    if (setupToken.purpose === "STAFF_INVITE") {
      await tx.staffInvitation.updateMany({
        where: { email: user.email, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
    }
    await tx.session.updateMany({
      where: { userId: user.id },
      data: { revokedAt: new Date() },
    });
  });

  await writeAuditLog({
    actorId: user.id,
    action: "PASSWORD_SETUP_COMPLETED",
    resourceType: "User",
    resourceId: user.id,
    payload: { purpose: setupToken.purpose },
    ipAddress,
  });

  return {
    email: user.email,
    mustEnrollMfa: user.mustEnrollMfa || user.roles.some((r) => STAFF_ROLES.includes(r.role as Role)),
    isStaff: user.roles.some((r) => STAFF_ROLES.includes(r.role as Role)),
  };
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentSessionId: string,
  ipAddress: string,
) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);

  const okCurrent = await verifyPassword(user.passwordHash, currentPassword);
  if (!okCurrent) {
    throw new AppError("INVALID_PASSWORD", "Current password is incorrect", 400);
  }

  const nextHash = await hashPassword(newPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash: nextHash } });
    // Revoke other sessions on password change
    await tx.session.updateMany({
      where: { userId, id: { not: currentSessionId } },
      data: { revokedAt: new Date() },
    });
  });

  await writeAuditLog({
    actorId: userId,
    action: "PASSWORD_CHANGED",
    resourceType: "User",
    resourceId: userId,
    ipAddress,
  });

  return { changed: true };
}
