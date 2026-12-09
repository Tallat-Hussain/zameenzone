import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { db } from "../src/lib/db";
import { getEnv } from "../src/lib/env";
import { generateOpaqueToken, sha256Hex } from "../src/lib/crypto";
import { hashPassword } from "../src/modules/auth/service";
import { getAdapters } from "../src/adapters/registry";
import { writeAuditLog } from "../src/lib/audit";

function loadEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvIfPresent();
  const env = getEnv();
  const rawEmail = env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const parsedEmail = z.string().email().safeParse(rawEmail);

  if (!parsedEmail.success) {
    console.error("BOOTSTRAP_ADMIN_EMAIL must be set to a valid email address.");
    process.exit(1);
  }
  const email = parsedEmail.data;

  // Refuse if an active Super Admin already exists
  const existingAdmin = await db.userRole.findFirst({
    where: { role: "ADMIN", isActive: true, user: { deletedAt: null, status: "ACTIVE" } },
    select: { id: true, userId: true },
  });
  if (existingAdmin) {
    console.error("REFUSED: An active Super Admin already exists. Use admin invitation/role management instead.");
    process.exit(1);
  }

  const existingUser = await db.user.findUnique({ where: { email } });
  if (existingUser) {
    console.error(`REFUSED: A user with email ${email} already exists.`);
    process.exit(1);
  }

  // Random unusable initial password; admin must use emailed one-time set-password link + enroll MFA
  const randomPasswordHash = await hashPassword(generateOpaqueToken(24) + "A1!");
  const setupToken = generateOpaqueToken(32);
  const setupTokenHash = sha256Hex(setupToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash: randomPasswordHash,
        fullName: "Platform Super Admin",
        emailVerified: true,
        mfaEnabled: false,
        mustChangePassword: true,
        mustEnrollMfa: true,
        status: "ACTIVE",
        verificationLevel: 5,
        profile: { create: { city: "Islamabad" } },
        preferences: { create: { locale: "en", marlaSqFt: 225 } },
        roles: {
          create: {
            role: "ADMIN",
            organizationId: null,
            isActive: true,
          },
        },
      },
    });

    await tx.passwordSetupToken.create({
      data: {
        userId: user.id,
        tokenHash: setupTokenHash,
        purpose: "BOOTSTRAP_ADMIN",
        expiresAt,
      },
    });

    return user;
  });

  const adminBaseUrl = (env.ADMIN_APP_URL || env.NEXT_PUBLIC_APP_URL).replace(/\/+$/, "");
  const setupUrl = `${adminBaseUrl}/en/set-password?token=${encodeURIComponent(setupToken)}`;

  try {
    await getAdapters().emailSender.send({
      to: email,
      subject: "ZAMEENZONE Super Admin Account Setup",
      text: `Your ZAMEENZONE Super Admin account has been initialized.\n\nSet your password and enroll mandatory TOTP MFA using this one-time link (valid 24 hours):\n${setupUrl}\n`,
      meta: { purpose: "BOOTSTRAP_ADMIN" },
    });
  } catch (err) {
    await db.user.delete({ where: { id: created.id } }).catch(() => {});
    console.error("Bootstrap rolled back because email delivery failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  }

  await writeAuditLog({
    actorId: created.id,
    actorRole: "SYSTEM_BOOTSTRAP",
    action: "SUPER_ADMIN_BOOTSTRAPPED",
    resourceType: "User",
    resourceId: created.id,
    payload: { email },
  });

  console.log(`Super Admin bootstrapped for ${email}. Password setup email dispatched.`);
  console.log(`One-time set-password link (valid 24 hours; keep confidential):\n${setupUrl}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Bootstrap failed:", err);
    process.exit(1);
  });
