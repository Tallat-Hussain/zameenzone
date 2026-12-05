import argon2 from "argon2";
import crypto from "crypto";
import { authenticator } from "otplib";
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
import { getEnv } from "@/lib/env";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 15 * 60 * 1000;

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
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
  const code = generateSixDigitOtp();
  const codeHash = sha256Hex(`${params.target}:${params.purpose}:${code}`);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await db.otpChallenge.create({
    data: {
      userId: params.userId,
      target: params.target,
      purpose: params.purpose,
      codeHash,
      expiresAt,
    },
  });

  const adapters = getAdapters();
  if (params.channel === "EMAIL") {
    await adapters.emailSender.send({
      to: params.target,
      subject: `ZAMEENZONE Verification Code (${params.purpose})`,
      text: `Your ZAMEENZONE verification code is: ${code}\nThis code expires in 15 minutes.`,
      meta: { purpose: params.purpose, code },
    });
  } else {
    await adapters.smsSender.send({
      to: params.target,
      body: `ZAMEENZONE OTP (${params.purpose}): ${code}. Valid for 15 minutes.`,
      channel: "SMS",
      meta: { purpose: params.purpose, code },
    });
  }

  return { expiresAt };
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
  const existingEmail = await db.user.findUnique({ where: { email: input.email } });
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
        email: input.email,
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

  await issueOtpChallenge({
    userId: created.user.id,
    target: created.user.email,
    purpose: "REGISTER_EMAIL",
    channel: "EMAIL",
  });

  if (created.user.phone) {
    await issueOtpChallenge({
      userId: created.user.id,
      target: created.user.phone,
      purpose: "REGISTER_PHONE",
      channel: "SMS",
    });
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
    outboxHint: "Check /dev/outbox for OTP codes in sandbox mode",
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
  const challenge = await db.otpChallenge.findFirst({
    where: {
      target: input.target,
      purpose: input.purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) {
    throw new AppError("OTP_INVALID_OR_EXPIRED", "OTP is invalid or expired", 400);
  }

  if (challenge.attempts >= 5) {
    throw new AppError("OTP_MAX_ATTEMPTS", "Maximum OTP verification attempts exceeded", 429);
  }

  const candidateHash = sha256Hex(`${input.target}:${input.purpose}:${input.code}`);
  if (candidateHash !== challenge.codeHash) {
    await db.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AppError("OTP_MISMATCH", "Invalid OTP code", 400);
  }

  await db.otpChallenge.update({
    where: { id: challenge.id },
    data: { consumedAt: new Date() },
  });

  if (challenge.userId && (input.purpose === "REGISTER_EMAIL" || input.purpose === "REGISTER_PHONE")) {
    const user = await db.user.findUnique({ where: { id: challenge.userId } });
    if (user) {
      const emailVerified = input.purpose === "REGISTER_EMAIL" ? true : user.emailVerified;
      const phoneVerified = input.purpose === "REGISTER_PHONE" ? true : user.phoneVerified;
      const nextLevel = emailVerified && (phoneVerified || !user.phone) ? Math.max(user.verificationLevel, 2) : user.verificationLevel;

      await db.user.update({
        where: { id: user.id },
        data: { emailVerified, phoneVerified, verificationLevel: nextLevel },
      });
    }
  }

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
  meta: { ipAddress: string; userAgent: string },
) {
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

  const isStaff = user.roles.some((r) => STAFF_ROLES.includes(r.role as Role));
  const env = getEnv();
  const skipStaffMfa = env.DEV_SKIP_STAFF_MFA && env.NODE_ENV !== "production";

  let mfaVerified = false;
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
    // Staff without MFA cannot assume staff privileges (TC-019)
    throw new AppError(
      "STAFF_MFA_REQUIRED",
      "Staff accounts require MFA setup before signing in",
      403,
    );
  }

  // Detect suspicious login: new IP + userAgent unseen in past 5 successful logins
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
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const session = await db.session.create({
    data: {
      userId: user.id,
      tokenHash,
      mfaVerified,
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
        linkUrl: "/dashboard/security",
      },
    });
    await getAdapters().emailSender.send({
      to: user.email,
      subject: "ZAMEENZONE Security Alert: New Sign-In",
      text: `A sign-in to your account occurred from ${meta.ipAddress}. If this was not you, terminate the session from Dashboard > Security.`,
    });
  }

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.roles[0]?.role ?? "CUSTOMER",
    action: "USER_LOGIN",
    resourceType: "Session",
    resourceId: session.id,
    payload: { suspicious, mfaVerified },
    ipAddress: meta.ipAddress,
  });

  return {
    token: rawToken,
    sessionId: session.id,
    expiresAt,
    suspicious,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.roles.map((r) => ({ role: r.role, organizationId: r.organizationId })),
      mfaEnabled: user.mfaEnabled,
      verificationLevel: user.verificationLevel,
    },
  };
}

export async function setupOrToggleMfa(
  userId: string,
  action: "INIT_SETUP" | "CONFIRM_ENABLE" | "DISABLE",
  code?: string,
) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { roles: true } });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);

  if (action === "INIT_SETUP") {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, "ZAMEENZONE", secret);
    await db.user.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: encryptSensitive(secret) },
    });
    return { secret, otpauthUrl };
  }

  if (action === "CONFIRM_ENABLE") {
    if (!user.mfaSecretEncrypted || !code) {
      throw new AppError("MFA_SETUP_REQUIRED", "Initialize MFA setup and provide code", 400);
    }
    const secret = decryptSensitive(user.mfaSecretEncrypted);
    if (!authenticator.check(code, secret)) {
      throw new AppError("INVALID_MFA_CODE", "Invalid verification code", 400);
    }
    await db.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
    await db.session.updateMany({ where: { userId }, data: { mfaVerified: true } });
    await writeAuditLog({
      actorId: userId,
      action: "MFA_ENABLED",
      resourceType: "User",
      resourceId: userId,
    });
    return { mfaEnabled: true };
  }

  // DISABLE
  const isStaff = user.roles.some((r) => STAFF_ROLES.includes(r.role as Role));
  if (isStaff) {
    throw new AppError("STAFF_MFA_MANDATORY", "Staff accounts cannot disable MFA", 403);
  }
  await db.user.update({ where: { id: userId }, data: { mfaEnabled: false, mfaSecretEncrypted: null } });
  return { mfaEnabled: false };
}
