import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { authenticator } from "otplib";
import { db } from "@/lib/db";
import { resetEnvCacheForTest } from "@/lib/env";
import { ProductionEmailSender } from "@/adapters/email/provider-email-sender";
import { getMarketAnalytics } from "@/modules/analytics/service";
import { loginUser, setPasswordFromToken, setupOrToggleMfa } from "@/modules/auth/service";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { GET as devOutboxGet } from "@/app/api/v1/dev/outbox/route";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestPropertyAndListing, createTestUser } from "../helpers/factories";
import { NextRequest } from "next/server";

describe("Phase C: Production Email Fail-Closed, Outbox 404, Real Analytics & Bootstrap Onboarding", () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origOutbox = process.env.ENABLE_DEV_OUTBOX;
  const origEmailProvider = process.env.EMAIL_PROVIDER;
  const origResend = process.env.RESEND_API_KEY;
  const origSmtp = process.env.SMTP_HOST;

  beforeAll(async () => {
    await resetTestDatabase();
  });

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
    process.env.ENABLE_DEV_OUTBOX = origOutbox;
    process.env.EMAIL_PROVIDER = origEmailProvider;
    process.env.RESEND_API_KEY = origResend;
    process.env.SMTP_HOST = origSmtp;
    resetEnvCacheForTest();
  });

  it("fails closed in production when no email provider is configured", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.ENABLE_DEV_OUTBOX = "false";
    process.env.EMAIL_PROVIDER = "";
    process.env.RESEND_API_KEY = "";
    process.env.SMTP_HOST = "";
    resetEnvCacheForTest();

    const sender = new ProductionEmailSender();
    await expect(
      sender.send({ to: "user@example.com", subject: "OTP", text: "123456" }),
    ).rejects.toThrow(/EMAIL_PROVIDER_UNCONFIGURED|Email delivery provider is not configured/);
  });

  it("returns 404 for /api/v1/dev/outbox in production", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.ENABLE_DEV_OUTBOX = "true";
    resetEnvCacheForTest();

    const req = new NextRequest("http://localhost:3000/api/v1/dev/outbox");
    const res = await devOutboxGet(req);
    expect(res.status).toBe(404);
  });

  it("computes analytics strictly from real data and says not enough data yet below threshold", async () => {
    const empty = await getMarketAnalytics();
    expect(empty.hasEnoughData).toBe(false);
    expect(empty.emptyMessage).toMatch(/Not enough data yet/i);

    const author = await createTestUser({ role: "CUSTOMER" });
    await createTestPropertyAndListing({ authorId: author.user.id, city: "Sahiwal", priceRupees: 20_000_000 });
    await createTestPropertyAndListing({ authorId: author.user.id, city: "Sahiwal", priceRupees: 22_000_000 });

    const twoSamples = await getMarketAnalytics();
    expect(twoSamples.hasEnoughData).toBe(false);
    expect(twoSamples.cityStats[0]?.suppressed).toBe(true);
    expect(twoSamples.cityStats[0]?.note).toMatch(/Not enough data yet/i);

    await createTestPropertyAndListing({ authorId: author.user.id, city: "Sahiwal", priceRupees: 24_000_000 });
    const threeSamples = await getMarketAnalytics();
    expect(threeSamples.hasEnoughData).toBe(true);
    expect(threeSamples.cityStats[0]?.suppressed).toBe(false);
    expect(threeSamples.cityStats[0]?.avgPricePerSqFt).toBeGreaterThan(0);
  });

  it("enforces set-password token and mandatory MFA enrollment on first staff login", async () => {
    const admin = await createTestUser({ role: "ADMIN", mfaEnabled: false });
    await db.user.update({
      where: { id: admin.user.id },
      data: { mustChangePassword: true, mustEnrollMfa: true },
    });

    const rawToken = generateOpaqueToken(32);
    await db.passwordSetupToken.create({
      data: {
        userId: admin.user.id,
        tokenHash: sha256Hex(rawToken),
        purpose: "BOOTSTRAP_ADMIN",
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    // Cannot log in before setting password
    await expect(
      loginUser(
        { identifier: admin.user.email, password: "AnyPassword1!" },
        { ipAddress: "127.0.0.1", userAgent: "vitest" },
      ),
    ).rejects.toThrow(/password setup/i);

    const setRes = await setPasswordFromToken(
      { token: rawToken, newPassword: "StrongPassword123!" },
      "127.0.0.1",
    );
    expect(setRes.mustEnrollMfa).toBe(true);

    // First login enters MFA enrollment required state (mfaVerified stays false)
    const firstLogin = await loginUser(
      { identifier: admin.user.email, password: "StrongPassword123!", },
      { ipAddress: "127.0.0.1", userAgent: "vitest", surface: "admin" },
    );
    expect(firstLogin.mfaEnrollmentRequired).toBe(true);

    const init = await setupOrToggleMfa(admin.user.id, "INIT_SETUP", undefined, firstLogin.sessionId);
    expect(init.qrDataUrl).toContain("data:image/png;base64");
    const code = authenticator.generate(init.secret!);
    const confirmed = await setupOrToggleMfa(admin.user.id, "CONFIRM_ENABLE", code, firstLogin.sessionId);
    expect(confirmed.mfaEnabled).toBe(true);

    const session = await db.session.findUnique({ where: { id: firstLogin.sessionId } });
    expect(session?.mfaVerified).toBe(true);
    expect(session?.surface).toBe("admin");
  });
});
