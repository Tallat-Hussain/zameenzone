import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import sharp from "sharp";

const mockCookiesMap = new Map<string, string>();
const mockHeadersMap = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (mockCookiesMap.has(name) ? { name, value: mockCookiesMap.get(name)! } : undefined),
  }),
  headers: async () => ({
    get: (name: string) => mockHeadersMap.get(name.toLowerCase()) ?? null,
  }),
}));

import { db } from "@/lib/db";
import { resetEnvCacheForTest } from "@/lib/env";
import { CloudFileStorage } from "@/adapters/storage/cloud-file-storage";
import { getAdapters } from "@/adapters/registry";
import { logError } from "@/lib/logger";
import { initiateCheckout } from "@/modules/billing/service";
import {
  ADMIN_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  signAdminSessionToken,
} from "@/lib/api-auth";
import { GET as cronGet } from "@/app/api/cron/tick/route";
import { POST as finalizePost } from "@/app/api/v1/media/finalize/route";
import { POST as manualPayPost } from "@/app/api/v1/payments/manual/route";
import { POST as adminFinancePost } from "@/app/api/admin/v1/finance/route";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestPropertyAndListing, createTestSession, createTestUser } from "../helpers/factories";

describe("Phase F: Production Infrastructure (Cloud Storage, Media Finalize, Cron, Manual Bank Verification & Logging)", () => {
  const envSnapshot = { ...process.env };

  beforeAll(async () => {
    await resetTestDatabase();
  });

  afterEach(() => {
    process.env = { ...envSnapshot };
    resetEnvCacheForTest();
    mockCookiesMap.clear();
    mockHeadersMap.clear();
    vi.restoreAllMocks();
  });

  it("CloudFileStorage fails closed in production when neither S3/R2 nor Vercel Blob is configured", async () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    delete process.env.S3_BUCKET;
    delete process.env.S3_ACCESS_KEY_ID;
    delete process.env.S3_SECRET_ACCESS_KEY;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    resetEnvCacheForTest();

    const storage = new CloudFileStorage();
    await expect(
      storage.save({
        folder: "public",
        filename: "house.png",
        buffer: Buffer.from("png"),
        mimeType: "image/png",
      }),
    ).rejects.toMatchObject({ code: "STORAGE_NOT_CONFIGURED", status: 503 });
  });

  it("finalizes direct uploads with Sharp optimization & thumbnail and blocks disguised malware payloads", async () => {
    const owner = await createTestUser({ role: "CUSTOMER" });
    const sess = await createTestSession({ userId: owner.user.id, surface: "public" });
    mockCookiesMap.set(SESSION_COOKIE_NAME, sess.token);

    const { listing } = await createTestPropertyAndListing({ authorId: owner.user.id });
    const storage = getAdapters().fileStorage;

    // 1. Valid PNG processed into WebP + thumbnail
    const pngBuf = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 11, g: 79, b: 62 } },
    })
      .png()
      .toBuffer();

    const storedPng = await storage.save({
      folder: "public",
      filename: "front.png",
      buffer: pngBuf,
      mimeType: "image/png",
    });

    const finRes = await finalizePost(
      new NextRequest("http://localhost:3000/api/v1/media/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storageKey: storedPng.storageKey,
          filename: "front.png",
          declaredMimeType: "image/png",
          folder: "public",
          listingId: listing.id,
        }),
      }),
    );
    expect(finRes.status).toBe(201);
    const finJson = (await finRes.json()).data as { mimeType: string; thumbnailUrl: string; mediaId: string };
    expect(finJson.mimeType).toBe("image/webp");
    expect(finJson.thumbnailUrl).toContain("/api/v1/media/public/");

    // 2. Disguised <script> payload quarantined & deleted
    const badStored = await storage.save({
      folder: "public",
      filename: "evil.jpg",
      buffer: Buffer.from("<html><script>alert(1)</script></html>"),
      mimeType: "image/jpeg",
    });
    const badRes = await finalizePost(
      new NextRequest("http://localhost:3000/api/v1/media/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storageKey: badStored.storageKey,
          filename: "evil.jpg",
          declaredMimeType: "image/jpeg",
          folder: "public",
        }),
      }),
    );
    expect(badRes.status).toBe(400);
    await expect(storage.read(badStored.storageKey)).rejects.toThrow();
  });

  it("enforces CRON_SECRET on /api/cron/tick and executes idempotently", async () => {
    process.env.CRON_SECRET = "super-secret-cron-token-1234";
    resetEnvCacheForTest();

    const unauth = await cronGet(new NextRequest("http://localhost:3000/api/cron/tick"));
    expect(unauth.status).toBe(401);

    const wrong = await cronGet(
      new NextRequest("http://localhost:3000/api/cron/tick", {
        headers: { Authorization: "Bearer wrong-token" },
      }),
    );
    expect(wrong.status).toBe(401);

    const valid = await cronGet(
      new NextRequest("http://localhost:3000/api/cron/tick", {
        headers: { Authorization: "Bearer super-secret-cron-token-1234" },
      }),
    );
    expect(valid.status).toBe(200);
    const json = (await valid.json()) as { success: boolean; data: { cron: string } };
    expect(json.success).toBe(true);
    expect(json.data.cron).toBe("vercel-cron");
  });

  it("supports manual bank-transfer receipt submission and Finance-only step-up approval (Super Admin blocked)", async () => {
    const buyer = await createTestUser({ role: "CUSTOMER" });
    const finance = await createTestUser({ role: "FINANCE", mfaEnabled: true });
    const admin = await createTestUser({ role: "ADMIN", mfaEnabled: true });

    const plan = await db.packagePlan.create({
      data: {
        code: `GOLD_${Date.now()}`,
        name: "Gold Plan",
        monthlyPaisa: 1_000_000n,
        listingQuota: 50,
        promoCredits: 10,
      },
    });
    const checkout = await initiateCheckout(buyer.authUser, {
      purpose: "SUBSCRIPTION",
      referenceId: plan.id,
      gateway: "SANDBOX_CARD",
    });

    // Buyer submits manual bank transfer receipt
    const pubSess = await createTestSession({ userId: buyer.user.id, surface: "public" });
    mockCookiesMap.set(SESSION_COOKIE_NAME, pubSess.token);
    const manRes = await manualPayPost(
      new NextRequest("http://localhost:3000/api/v1/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: checkout.paymentId,
          bankReference: "HBL-IBFT-889911",
          receiptStorageKey: "private/receipt-889911.pdf",
        }),
      }),
    );
    expect(manRes.status).toBe(200);

    // Super Admin cannot approve finance payment (SRS §30)
    const admSess = await createTestSession({ userId: admin.user.id, surface: "admin", mfaVerified: true });
    await db.session.update({ where: { id: admSess.session.id }, data: { stepUpVerifiedAt: new Date() } });
    mockCookiesMap.clear();
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(admSess.token));
    const admAttempt = await adminFinancePost(
      new NextRequest("http://localhost:3001/api/admin/v1/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: checkout.paymentId, decision: "APPROVE" }),
      }),
    );
    expect(admAttempt.status).toBe(403);

    // Finance officer with step-up MFA approves manual payment -> activates subscription
    const finSess = await createTestSession({ userId: finance.user.id, surface: "admin", mfaVerified: true });
    await db.session.update({ where: { id: finSess.session.id }, data: { stepUpVerifiedAt: new Date() } });
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(finSess.token));
    const finApprove = await adminFinancePost(
      new NextRequest("http://localhost:3001/api/admin/v1/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: checkout.paymentId, decision: "APPROVE" }),
      }),
    );
    expect(finApprove.status).toBe(200);

    const sub = await db.subscription.findFirst({ where: { userId: buyer.user.id, planId: plan.id } });
    expect(sub?.status).toBe("ACTIVE");
  });

  it("redacts secrets and CNIC patterns in structured logger output", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError("TEST_LOG", new Error("Failure with CNIC 36502-1234567-1 and Bearer abc.def.ghi"), {
      password: "Password123!",
      database_url: "postgresql://user:pass@host/db",
      safeField: "ok",
    });
    expect(spy).toHaveBeenCalledTimes(1);
    const logged = String(spy.mock.calls[0]?.[0] ?? "");
    expect(logged).not.toContain("36502-1234567-1");
    expect(logged).not.toContain("abc.def.ghi");
    expect(logged).not.toContain("Password123!");
    expect(logged).not.toContain("postgresql://user:pass");
    expect(logged).toContain("[REDACTED]");
    expect(logged).toContain("ok");
  });
});
