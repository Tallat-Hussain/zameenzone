import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { authenticator } from "otplib";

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

import middleware from "@/middleware";
import { db } from "@/lib/db";
import { can } from "@/lib/authz";
import { resetEnvCacheForTest } from "@/lib/env";
import { inviteStaffMember, resolveApprovalRequest } from "@/modules/admin/service";
import { loginUser, setPasswordFromToken, setupOrToggleMfa } from "@/modules/auth/service";
import {
  ADMIN_SESSION_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  getCurrentAdminSessionUser,
  getCurrentPublicSessionUser,
  requireAdminAuth,
  signAdminSessionToken,
} from "@/lib/api-auth";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestSession, createTestUser } from "../helpers/factories";
import { GET as adminVerGet } from "@/app/api/admin/v1/verification/route";
import { GET as adminFinGet } from "@/app/api/admin/v1/finance/route";

describe("Phase D: Surface Separation, Session Isolation, CSRF, Step-Up MFA & SRS §30 Access Matrix", () => {
  const origSurface = process.env.APP_SURFACE;

  beforeAll(async () => {
    await resetTestDatabase();
  });

  afterEach(() => {
    process.env.APP_SURFACE = origSurface;
    resetEnvCacheForTest();
    mockCookiesMap.clear();
    mockHeadersMap.clear();
  });

  it("public surface middleware returns 404 for all admin UI & admin API routes", () => {
    process.env.APP_SURFACE = "public";
    const blockedOnPublic = [
      "/en/admin",
      "/ur/admin/login",
      "/en/portal/admin",
      "/en/portal/verifier",
      "/en/portal/finance",
      "/en/portal/support",
      "/en/portal/cms",
      "/api/admin/v1/overview",
      "/api/v1/admin/overview",
    ];
    for (const p of blockedOnPublic) {
      const res = middleware(new NextRequest(`http://localhost:3000${p}`));
      expect(res.status, `Expected 404 on public surface for ${p}`).toBe(404);
    }

    const allowedPublic = middleware(new NextRequest("http://localhost:3000/en/buy"));
    expect(allowedPublic.status).not.toBe(404);
  });

  it("admin surface middleware returns 404 for public routes & /api/v1/* and enforces X-Admin-CSRF", () => {
    process.env.APP_SURFACE = "admin";
    const blockedOnAdmin = [
      "/en",
      "/en/buy",
      "/en/dashboard",
      "/en/portal/agent",
      "/api/v1/search",
      "/api/v1/users/me",
    ];
    for (const p of blockedOnAdmin) {
      const res = middleware(new NextRequest(`http://localhost:3001${p}`));
      expect(res.status, `Expected 404 on admin surface for ${p}`).toBe(404);
    }

    const rootRedirect = middleware(new NextRequest("http://localhost:3001/"));
    expect(rootRedirect.status).toBe(307);
    expect(rootRedirect.headers.get("location")).toContain("/en/admin/login");

    const csrfMissing = middleware(
      new NextRequest("http://localhost:3001/api/admin/v1/config", { method: "POST" }),
    );
    expect(csrfMissing.status).toBe(403);

    const csrfOk = middleware(
      new NextRequest("http://localhost:3001/api/admin/v1/config", {
        method: "POST",
        headers: { "x-admin-csrf": "1" },
      }),
    );
    expect(csrfOk.status).not.toBe(403);
    expect(csrfOk.status).not.toBe(404);
  });

  it("enforces SRS §30: Super Admin cannot access private verification evidence or raw finance routes", async () => {
    const admin = await createTestUser({ role: "ADMIN", mfaEnabled: true });
    expect(can(admin.authUser, "verification:review")).toBe(false);
    expect(can(admin.authUser, "document:read_private", { requesterId: "other-user" })).toBe(false);
    expect(can(admin.authUser, "finance:report_read")).toBe(false);
    expect(can(admin.authUser, "finance:refund")).toBe(false);
    expect(can(admin.authUser, "admin:config_manage")).toBe(true);

    const admSess = await createTestSession({
      userId: admin.user.id,
      surface: "admin",
      mfaVerified: true,
    });
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(admSess.token));

    const verRes = await adminVerGet();
    expect(verRes.status).toBe(403);
    const finRes = await adminFinGet();
    expect(finRes.status).toBe(403);

    const verifier = await createTestUser({ role: "VERIFIER", mfaEnabled: true });
    const verSess = await createTestSession({ userId: verifier.user.id, surface: "admin", mfaVerified: true });
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(verSess.token));
    const verAllowed = await adminVerGet();
    expect(verAllowed.status).toBe(200);

    const finance = await createTestUser({ role: "FINANCE", mfaEnabled: true });
    const finSess = await createTestSession({ userId: finance.user.id, surface: "admin", mfaVerified: true });
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(finSess.token));
    const finAllowed = await adminFinGet();
    expect(finAllowed.status).toBe(200);
  });

  it("isolates public vs admin session tokens across surfaces and enforces MFA step-up", async () => {
    const admin = await createTestUser({ role: "ADMIN", mfaEnabled: true });
    const pubSess = await createTestSession({ userId: admin.user.id, surface: "public", mfaVerified: true });
    const admSess = await createTestSession({ userId: admin.user.id, surface: "admin", mfaVerified: true });

    // 1) Public session token placed in admin cookie (even validly signed) must be rejected by admin surface
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(pubSess.token));
    expect(await getCurrentAdminSessionUser()).toBeNull();

    // 2) Admin session token placed in public cookie must be rejected by public surface
    mockCookiesMap.clear();
    mockCookiesMap.set(SESSION_COOKIE_NAME, admSess.token);
    expect(await getCurrentPublicSessionUser()).toBeNull();

    // 3) Valid admin session without recent stepUpVerifiedAt fails STEP_UP_REQUIRED when requireStepUp: true
    mockCookiesMap.clear();
    mockCookiesMap.set(ADMIN_SESSION_COOKIE_NAME, signAdminSessionToken(admSess.token));
    await expect(requireAdminAuth({ requireStepUp: true })).rejects.toMatchObject({
      code: "STEP_UP_REQUIRED",
      status: 403,
    });

    // 4) After recent step-up, requireStepUp succeeds
    await db.session.update({
      where: { id: admSess.session.id },
      data: { stepUpVerifiedAt: new Date() },
    });
    const stepped = await requireAdminAuth({ requireStepUp: true });
    expect(stepped.stepUpValid).toBe(true);
    expect(stepped.user.id).toBe(admin.user.id);
  });

  it("supports admin staff invitation with dual approval and forced MFA enrollment on first login", async () => {
    const origEmailProvider = process.env.EMAIL_PROVIDER;
    const origResend = process.env.RESEND_API_KEY;
    const origSmtp = process.env.SMTP_HOST;
    process.env.EMAIL_PROVIDER = "";
    process.env.RESEND_API_KEY = "";
    process.env.SMTP_HOST = "";
    resetEnvCacheForTest();
    try {
      const admin1 = await createTestUser({ role: "ADMIN", mfaEnabled: true });
      const admin2 = await createTestUser({ role: "ADMIN", mfaEnabled: true });

      const inviteEmail = `newverifier-${Date.now()}@zameenzone.local`;
      const req1 = await inviteStaffMember(admin1.authUser, {
        email: inviteEmail,
        fullName: "Invited Verifier",
        role: "VERIFIER",
      });
      expect(req1.status).toBe("PENDING_DUAL_APPROVAL");

      // Self-approval rejected
      await expect(
        resolveApprovalRequest(admin1.authUser, (req1 as { approvalRequestId: string }).approvalRequestId, "APPROVE"),
      ).rejects.toThrow(/second authorized officer/i);

      // Second admin approves -> creates user + setup token + invitation email
      const approved = await resolveApprovalRequest(
        admin2.authUser,
        (req1 as { approvalRequestId: string }).approvalRequestId,
        "APPROVE",
      );
      expect(approved.status).toBe("INVITED");
      expect((approved as { approvalStatus?: string }).approvalStatus).toBe("APPROVED");

      const outboxMsg = await db.outboxMessage.findFirst({
        where: { recipient: inviteEmail },
        orderBy: { createdAt: "desc" },
      });
      expect(outboxMsg).not.toBeNull();
      const tokenMatch = outboxMsg!.body.match(/token=([a-f0-9]+)/i);
      expect(tokenMatch).not.toBeNull();

      const setRes = await setPasswordFromToken(
        { token: decodeURIComponent(tokenMatch![1]!), newPassword: "VerifierPass123!" },
        "127.0.0.1",
      );
      expect(setRes.mustEnrollMfa).toBe(true);

      // First login on admin surface triggers MFA enrollment required
      const login1 = await loginUser(
        { identifier: inviteEmail, password: "VerifierPass123!" },
        { ipAddress: "127.0.0.1", userAgent: "vitest", surface: "admin" },
      );
      expect(login1.mfaEnrollmentRequired).toBe(true);

      const init = await setupOrToggleMfa(login1.user.id, "INIT_SETUP", undefined, login1.sessionId);
      const code = authenticator.generate(init.secret!);
      const conf = await setupOrToggleMfa(login1.user.id, "CONFIRM_ENABLE", code, login1.sessionId);
      expect(conf.mfaEnabled).toBe(true);
    } finally {
      process.env.EMAIL_PROVIDER = origEmailProvider;
      process.env.RESEND_API_KEY = origResend;
      process.env.SMTP_HOST = origSmtp;
      resetEnvCacheForTest();
    }
  });
});
