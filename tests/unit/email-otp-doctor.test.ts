import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { db } from "@/lib/db";
import { resetEnvCacheForTest, getEnv, resolveEmailProviderConfig } from "@/lib/env";
import { ProductionEmailSender } from "@/adapters/email/provider-email-sender";
import { issueOtpChallenge, loginUser, registerUser, resendOtpChallenge, verifyOtpCode } from "@/modules/auth/service";
import { GET as publicHealthGet } from "@/app/api/v1/health/route";
import { resetTestDatabase } from "../helpers/test-db";

describe("Fail-loudly Email, OTP Consistency, and Minimal Public Health", () => {
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    await resetTestDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
    resetEnvCacheForTest();
  });

  it("validates EMAIL_PROVIDER and EMAIL_FROM per provider", () => {
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.EMAIL_FROM = "not-an-email";
    resetEnvCacheForTest();

    const badFrom = resolveEmailProviderConfig(getEnv());
    expect(badFrom.ok).toBe(false);
    if (!badFrom.ok) expect(badFrom.code).toBe("EMAIL_CONFIG_INVALID");

    process.env.EMAIL_PROVIDER = "smtp";
    process.env.SMTP_HOST = "";
    process.env.EMAIL_FROM = "ZAMEENZONE <no-reply@zameenzone.pk>";
    resetEnvCacheForTest();

    const missingHost = resolveEmailProviderConfig(getEnv());
    expect(missingHost.ok).toBe(false);
    if (!missingHost.ok) expect(missingHost.code).toBe("EMAIL_PROVIDER_UNCONFIGURED");
  });

  it("fails loudly and rolls back user + marks OTP unusable when Resend rejects delivery", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test_secret_do_not_log";
    process.env.EMAIL_FROM = "ZAMEENZONE <no-reply@zameenzone.pk>";
    resetEnvCacheForTest();

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ name: "validation_error", message: "Domain not verified" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const email = `rollback-${Date.now()}@example.com`;
    await expect(
      registerUser(
        {
          fullName: "Rollback Tester",
          email,
          password: "Password123!",
          role: "CUSTOMER",
        },
        { ipAddress: "127.0.0.1", userAgent: "vitest" },
      ),
    ).rejects.toThrow(/rejected by the mail provider/i);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    // User must have been rolled back so retry does not fail with EMAIL_EXISTS
    const userAfter = await db.user.findUnique({ where: { email } });
    expect(userAfter).toBeNull();
  });

  it("enforces OTP cooldown, attempt limits, and unverified-email login block", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    process.env.EMAIL_PROVIDER = "";
    process.env.RESEND_API_KEY = "";
    process.env.SMTP_HOST = "";
    resetEnvCacheForTest();

    const email = `otpflow-${Date.now()}@example.com`;
    await registerUser(
      {
        fullName: "OTP Flow User",
        email,
        password: "Password123!",
        role: "CUSTOMER",
      },
      { ipAddress: "127.0.0.1", userAgent: "vitest" },
    );

    // Unverified user cannot sign in before verifying OTP
    await expect(
      loginUser(
        { identifier: email, password: "Password123!" },
        { ipAddress: "127.0.0.1", userAgent: "vitest" },
      ),
    ).rejects.toThrow(/verify your email/i);

    // Immediate resend triggers 60s cooldown
    await expect(
      resendOtpChallenge({ target: email, purpose: "REGISTER_EMAIL" }, "127.0.0.1"),
    ).rejects.toThrow(/wait \d+ seconds/i);

    // Backdate createdAt to test resend & invalidation of old OTP
    await db.otpChallenge.updateMany({
      where: { target: email, purpose: "REGISTER_EMAIL" },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });

    await resendOtpChallenge({ target: email, purpose: "REGISTER_EMAIL" }, "127.0.0.1");

    // Wrong attempts lock out after 5 tries
    for (let i = 0; i < 5; i++) {
      await expect(
        verifyOtpCode({ target: email, purpose: "REGISTER_EMAIL", code: "000000" }, "127.0.0.1"),
      ).rejects.toThrow(/Invalid OTP/i);
    }
    await expect(
      verifyOtpCode({ target: email, purpose: "REGISTER_EMAIL", code: "000000" }, "127.0.0.1"),
    ).rejects.toThrow(/Maximum OTP/i);
  });

  it("marks failed standalone OTP dispatch unusable without locking cooldown", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.EMAIL_FROM = "ZAMEENZONE <no-reply@zameenzone.pk>";
    resetEnvCacheForTest();

    vi.spyOn(ProductionEmailSender.prototype, "send").mockRejectedValueOnce(new Error("Transient failure"));
    const target = `retry-${Date.now()}@example.com`;
    await expect(
      issueOtpChallenge({ target, purpose: "PASSWORD_RESET", channel: "EMAIL" }),
    ).rejects.toThrow(/Transient failure/);

    const failedRows = await db.otpChallenge.findMany({ where: { target, purpose: "PASSWORD_RESET" } });
    expect(failedRows.length).toBe(1);
    expect(failedRows[0]?.consumedAt).not.toBeNull();

    // Immediate retry succeeds because failed dispatch does not trigger cooldown
    vi.spyOn(ProductionEmailSender.prototype, "send").mockResolvedValueOnce({ messageId: "ok-1" });
    const okRes = await issueOtpChallenge({ target, purpose: "PASSWORD_RESET", channel: "EMAIL" });
    expect(okRes.cooldownSeconds).toBe(60);
  });

  it("public /api/v1/health returns minimal status without leaking counts or config", async () => {
    const res = await publicHealthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; data: Record<string, unknown> };
    expect(json.success).toBe(true);
    expect(json.data.status).toBe("ok");
    expect(json.data.db).toBe("connected");
    expect(json.data).not.toHaveProperty("counts");
    expect(json.data).not.toHaveProperty("lastJobRun");
    expect(json.data).not.toHaveProperty("auditChainValid");
  });
});
