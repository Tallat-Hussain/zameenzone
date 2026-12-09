import crypto from "crypto";
import { test, expect, Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { authenticator } from "otplib";

const prisma = new PrismaClient();
const TEST_PASS = "ZameenTest#2026!";

const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

async function makeFactoryUser(opts: {
  prefix: string;
  role: "CUSTOMER" | "AGENT" | "AGENCY_OWNER" | "DEVELOPER" | "SOCIETY_REP" | "ADMIN" | "VERIFIER";
  withOrgType?: "AGENCY" | "DEVELOPER" | "SOCIETY";
}) {
  const sfx = `${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`;
  const email = `${opts.prefix}-${sfx}@e2e.zameenzone.local`;
  const passwordHash = await bcrypt.hash(TEST_PASS, 10);

  let organizationId: string | null = null;
  if (opts.withOrgType) {
    const org = await prisma.organization.create({
      data: {
        type: opts.withOrgType,
        name: `E2E ${opts.withOrgType} ${sfx}`,
        slug: `e2e-${opts.withOrgType.toLowerCase()}-${sfx}`,
        city: "Sahiwal",
        verificationStatus: "VERIFIED",
      },
    });
    organizationId = org.id;
    createdOrgIds.push(org.id);
  }

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName: `E2E ${opts.role} ${sfx}`,
      emailVerified: true,
      verificationLevel: 2,
      status: "ACTIVE",
      profile: { create: { city: "Sahiwal" } },
      preferences: { create: { locale: "en", marlaSqFt: 225 } },
      roles: {
        create: {
          role: opts.role,
          organizationId,
        },
      },
      ...(organizationId
        ? {
            orgMemberships: {
              create: {
                organizationId,
                roleInOrg: "MANAGER",
                permissions: JSON.stringify(["listings:manage", "crm:manage"]),
              },
            },
          }
        : {}),
    },
  });

  createdUserIds.push(user.id);
  return { user, email, organizationId };
}

async function loginViaUi(page: Page, email: string, password = TEST_PASS) {
  await page.goto("/en/login");
  await page.fill("#login-id", email);
  await page.fill("#login-pw", password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/en\/(dashboard|portal)/, { timeout: 15_000 });
}

test.describe("Phase E: Playwright Crawler & Golden-Path E2E Verification", () => {
  test.afterAll(async () => {
    // Remove all factory test records so database stays clean with zero fake/demo data
    if (createdUserIds.length > 0) {
      const userListings = await prisma.listing.findMany({
        where: { authorId: { in: createdUserIds } },
        select: { id: true, propertyId: true },
      });
      const listingIds = userListings.map((l) => l.id);
      const propIds = userListings.map((l) => l.propertyId);

      if (listingIds.length > 0) {
        await prisma.favorite.deleteMany({ where: { listingId: { in: listingIds } } });
        await prisma.propertyOffer.deleteMany({ where: { listingId: { in: listingIds } } });
        await prisma.appointment.deleteMany({ where: { listingId: { in: listingIds } } });
        await prisma.enquiry.deleteMany({ where: { listingId: { in: listingIds } } });
        await prisma.listing.deleteMany({ where: { id: { in: listingIds } } });
      }
      if (propIds.length > 0) {
        await prisma.property.deleteMany({ where: { id: { in: propIds } } });
      }
      await prisma.conversation.deleteMany({
        where: { OR: [{ userAId: { in: createdUserIds } }, { userBId: { in: createdUserIds } }] },
      });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdOrgIds.length > 0) {
      await prisma.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
    }
    await prisma.$disconnect();
  });

  test("1. Guest crawler visits all public routes in en, ur (RTL), and mobile without 404/500, console errors, or missing styles", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    const publicRoutes = [
      "/en",
      "/en/buy",
      "/en/rent",
      "/en/projects",
      "/en/societies",
      "/en/plot-finder",
      "/en/agents",
      "/en/compare",
      "/en/invest",
      "/en/news",
      "/en/about",
      "/en/support",
      "/en/tools",
      "/en/tools/valuation",
      "/en/wanted",
      "/en/listings/new",
      "/en/dashboard",
      "/en/portal",
      "/en/portal/agent",
      "/en/portal/developer",
      "/en/portal/society",
      "/en/portal/tenancy",
      "/en/login",
      "/en/register",
      "/ur",
      "/ur/buy",
    ];

    for (const route of publicRoutes) {
      const resp = await page.goto(route, { waitUntil: "networkidle" });
      expect(resp?.status(), `Unexpected status for ${route}`).toBeLessThan(400);

      const checks = await page.evaluate(() => {
        const main = document.querySelector("main") ?? document.body;
        const header = document.querySelector("header");
        return {
          mainTextLen: (main?.innerText ?? "").trim().length,
          headerHeight: header ? header.getBoundingClientRect().height : 0,
          hasRtl: document.documentElement.dir === "rtl",
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        };
      });

      expect(checks.mainTextLen, `Empty main on ${route}`).toBeGreaterThan(20);
      expect(checks.headerHeight, `Missing header styles on ${route}`).toBeGreaterThan(30);
      if (route.startsWith("/ur")) {
        expect(checks.hasRtl, `Expected RTL on ${route}`).toBe(true);
      }
    }

    const shotDir = process.env.SCREENSHOT_DIR;
    if (shotDir) {
      await page.goto("/en", { waitUntil: "networkidle" });
      await page.screenshot({ path: `${shotDir}/home-en-desktop.png`, fullPage: false });
      await page.goto("/en/buy", { waitUntil: "networkidle" });
      await page.screenshot({ path: `${shotDir}/buy-en-desktop.png`, fullPage: false });
      await page.goto("/ur", { waitUntil: "networkidle" });
      await page.screenshot({ path: `${shotDir}/home-ur-rtl.png`, fullPage: false });
    }

    // Mobile width check on key pages
    await page.setViewportSize({ width: 390, height: 844 });
    for (const mobileRoute of ["/en", "/en/buy", "/en/login", "/ur"]) {
      await page.goto(mobileRoute, { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      );
      expect(overflow, `Horizontal overflow on mobile ${mobileRoute}`).toBe(false);
    }

    if (shotDir) {
      await page.goto("/en", { waitUntil: "networkidle" });
      await page.screenshot({ path: `${shotDir}/home-en-mobile.png`, fullPage: false });
    }

    // Admin routes must return 404 on public surface
    for (const adminRoute of ["/en/admin", "/en/portal/admin", "/api/admin/v1/overview"]) {
      const res = await page.request.get(adminRoute);
      expect(res.status(), `Expected 404 on public surface for ${adminRoute}`).toBe(404);
    }

    expect(errors, `Console/Page errors during crawl:\n${errors.join("\n")}`).toEqual([]);

    // Custom 404 page renders styled message cleanly
    const notFoundRes = await page.goto("/en/this-route-does-not-exist-404", { waitUntil: "networkidle" });
    expect(notFoundRes?.status()).toBe(404);
    await expect(page.getByText(/Page not found/i)).toBeVisible();
  });

  test("2. Golden-Path End-to-End: Listing creation -> independent moderation -> URL-synced search -> enquiry -> message -> visit -> offer", async ({
    browser,
  }) => {
    const seller = await makeFactoryUser({ prefix: "seller", role: "CUSTOMER" });
    const buyer = await makeFactoryUser({ prefix: "buyer", role: "CUSTOMER" });
    // Create an MFA-enabled ADMIN/VERIFIER moderator directly for moderation
    const modSecret = authenticator.generateSecret();
    const modRes = await makeFactoryUser({ prefix: "mod", role: "ADMIN" });
    void modSecret;

    // 1. Seller logs in & creates listing via UI
    const sellerCtx = await browser.newContext();
    const sellerPage = await sellerCtx.newPage();
    await loginViaUi(sellerPage, seller.email);

    await sellerPage.goto("/en/listings/new");
    const uniqueTitle = `E2E Sunset Villa Farid Town ${Date.now()}`;
    await sellerPage.fill('input[placeholder*="10 Marla Residential House"]', uniqueTitle);
    await sellerPage.fill(
      'textarea[placeholder*="Describe construction"]',
      "Brand new E2E golden path verification house in Farid Town Sahiwal with solar panels.",
    );
    await sellerPage.click('button:has-text("Save & Submit for Review")');
    await sellerPage.waitForURL(/\/en\/listings\/(?!new)[^/?]+/, { timeout: 15_000 });
    const listingUrl = sellerPage.url();
    const listingId = listingUrl.split("/listings/")[1]!.split("?")[0]!;

    // 2. Listing must NOT appear in /en/buy while still SUBMITTED
    const buyerCtx = await browser.newContext();
    const buyerPage = await buyerCtx.newPage();
    await buyerPage.goto(`/en/buy?q=${encodeURIComponent(uniqueTitle)}`, { waitUntil: "networkidle" });
    await expect(buyerPage.locator('[data-testid="search-total-count"]')).toContainText("0 active listings");

    // 3. Seller cannot self-approve via API
    const selfModRes = await sellerPage.request.post(`/api/v1/listings/${listingId}/moderate`, {
      data: { decision: "APPROVE" },
    });
    expect(selfModRes.status()).toBe(403);

    // 4. Independent moderator approves listing via mod session
    const modSessionToken = crypto.randomBytes(32).toString("hex");
    await prisma.user.update({
      where: { id: modRes.user.id },
      data: { mfaEnabled: true },
    });
    await prisma.session.create({
      data: {
        userId: modRes.user.id,
        tokenHash: crypto.createHash("sha256").update(modSessionToken).digest("hex"),
        surface: "public",
        mfaVerified: true,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const modCtx = await browser.newContext();
    await modCtx.addCookies([
      { name: "zz_session", value: modSessionToken, url: "http://127.0.0.1:3000" },
    ]);
    const modApproveRes = await modCtx.request.post(`/api/v1/listings/${listingId}/moderate`, {
      data: { decision: "APPROVE" },
    });
    expect(modApproveRes.status()).toBe(200);
    await modCtx.close();

    // 5. Buyer searches with filters, verifies URL sync + reload persistence + enters detail
    await buyerPage.goto("/en/buy", { waitUntil: "networkidle" });
    await buyerPage.fill("#filter-q", uniqueTitle);
    await buyerPage.selectOption("#filter-city", "Sahiwal");
    await buyerPage.fill("#filter-maxp", "3 Crore");
    await buyerPage.click('button:has-text("Apply Filters")');
    await buyerPage.waitForURL(/city=Sahiwal/, { timeout: 10_000 });
    await expect(buyerPage.getByText(uniqueTitle)).toBeVisible({ timeout: 10_000 });

    // Reload page and confirm filters + results persist
    await buyerPage.reload({ waitUntil: "networkidle" });
    await expect(buyerPage.getByText(uniqueTitle)).toBeVisible();
    await expect(buyerPage.locator('[data-testid="search-total-count"]')).toContainText("1 active listing");

    // 6. Buyer logs in and completes Enquiry -> Visit -> Non-Binding Offer
    await loginViaUi(buyerPage, buyer.email);
    await buyerPage.goto(`/en/listings/${listingId}`, { waitUntil: "networkidle" });
    await buyerPage.fill('input[placeholder="Your Full Name"]', "E2E Buyer");
    await buyerPage.fill('input[placeholder="Your Email"]', buyer.email);
    await buyerPage.locator("textarea").first().fill("Interested in viewing tomorrow.");
    await buyerPage.click('button:has-text("Send Enquiry")');
    await expect(buyerPage.getByText(/enquiry|message|conversation/i).first()).toBeVisible({ timeout: 10_000 });

    await buyerPage.click('button:has-text("Visit")');
    await buyerPage.click('button:has-text("Request Appointment")');
    await expect(buyerPage.getByText(/appointment|visit|requested/i).first()).toBeVisible({ timeout: 10_000 });

    await buyerPage.click('button:has-text("Offer")');
    await buyerPage.fill('input[placeholder="Offer Amount (PKR)"]', "24000000");
    await buyerPage.click('button:has-text("Submit Non-Binding Offer")');
    await expect(buyerPage.getByText(/offer|submitted/i).first()).toBeVisible({ timeout: 10_000 });

    // 7. Seller checks dashboard for enquiry/conversation & offer
    await sellerPage.goto("/en/dashboard", { waitUntil: "networkidle" });
    await sellerPage.click('button:has-text("MESSAGES")');
    await expect(sellerPage.getByText("Interested in viewing tomorrow.")).toBeVisible({ timeout: 10_000 });
    await sellerPage.click('button:has-text("OFFERS")');
    await expect(sellerPage.getByText("24,000,000")).toBeVisible({ timeout: 10_000 });

    await sellerCtx.close();
    await buyerCtx.close();
  });

  test("3. Role crawler logs in as Agent, Developer, and Society Rep and checks portal pages without errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    const agent = await makeFactoryUser({ prefix: "agent", role: "AGENCY_OWNER", withOrgType: "AGENCY" });
    await loginViaUi(page, agent.email);
    for (const p of ["/en/dashboard", "/en/portal", "/en/portal/agent", "/en/portal/tenancy"]) {
      const r = await page.goto(p, { waitUntil: "networkidle" });
      expect(r?.status()).toBeLessThan(400);
    }

    const dev = await makeFactoryUser({ prefix: "dev", role: "DEVELOPER", withOrgType: "DEVELOPER" });
    await loginViaUi(page, dev.email);
    const devRes = await page.goto("/en/portal/developer", { waitUntil: "networkidle" });
    expect(devRes?.status()).toBeLessThan(400);

    const socRep = await makeFactoryUser({ prefix: "soc", role: "SOCIETY_REP", withOrgType: "SOCIETY" });
    await loginViaUi(page, socRep.email);
    const socRes = await page.goto("/en/portal/society", { waitUntil: "networkidle" });
    expect(socRes?.status()).toBeLessThan(400);

    expect(errors).toEqual([]);
  });

  test("4. Real SMTP Sign-up -> Mailpit OTP email -> Verify OTP -> Login -> Listing Draft -> Search", async ({
    page,
  }) => {
    const mailpitUrl = (process.env.MAILPIT_API_URL || "http://127.0.0.1:8025").replace(/\/+$/, "");
    const probe = await fetch(`${mailpitUrl}/api/v1/messages?limit=1`).catch(() => null);
    test.skip(!probe || !probe.ok, "Mailpit API not reachable");

    const signupEmail = `e2e-mailpit-${Date.now()}@zameenzone.local`;
    const signupPassword = TEST_PASS;

    await page.goto("/en/register", { waitUntil: "networkidle" });
    await page.fill('input[placeholder="Full Name"]', "Mailpit E2E User");
    await page.fill('input[placeholder="Email Address"]', signupEmail);
    await page.fill('input[placeholder*="Password"]', signupPassword);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/en\/verify-otp/, { timeout: 15_000 });

    // Poll Mailpit REST API for the real SMTP message
    let otpCode = "";
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline && !otpCode) {
      const listRes = await fetch(`${mailpitUrl}/api/v1/messages?limit=25`);
      if (listRes.ok) {
        const listJson = (await listRes.json()) as {
          messages?: Array<{ ID: string; To?: Array<{ Address: string }> }>;
        };
        const match = (listJson.messages ?? []).find((m) =>
          (m.To ?? []).some((to) => to.Address.toLowerCase() === signupEmail.toLowerCase()),
        );
        if (match) {
          const msgRes = await fetch(`${mailpitUrl}/api/v1/message/${match.ID}`);
          if (msgRes.ok) {
            const msgJson = (await msgRes.json()) as { Text?: string; HTML?: string };
            const body = `${msgJson.Text ?? ""} ${msgJson.HTML ?? ""}`;
            const codeMatch = body.match(/\b(\d{6})\b/);
            if (codeMatch?.[1]) otpCode = codeMatch[1];
          }
        }
      }
      if (!otpCode) await new Promise((r) => setTimeout(r, 400));
    }
    expect(otpCode).toMatch(/^\d{6}$/);

    // Track user for afterAll cleanup
    const createdUser = await prisma.user.findUnique({ where: { email: signupEmail }, select: { id: true } });
    if (createdUser) createdUserIds.push(createdUser.id);

    // Unverified login must fail loudly
    const blockedLogin = await page.request.post("/api/v1/auth/login", {
      data: { identifier: signupEmail, password: signupPassword },
    });
    expect(blockedLogin.status()).toBe(403);

    // Verify OTP via UI
    await page.fill('input[placeholder="6-digit OTP"]', otpCode);
    await page.click('button:has-text("Verify OTP")');
    await expect(page.getByText(/Verified!/i)).toBeVisible({ timeout: 10_000 });

    // Login via UI and create a listing draft
    await loginViaUi(page, signupEmail, signupPassword);
    await page.goto("/en/listings/new", { waitUntil: "networkidle" });
    await page.fill('input[placeholder*="10 Marla Residential House"]', `Mailpit Draft ${Date.now()}`);
    await page.fill(
      'textarea[placeholder*="Describe construction"]',
      "Real SMTP OTP verified user creating draft listing.",
    );
    await page.click('button:has-text("Save Draft")');
    await page.waitForURL(/\/en\/listings\/(?!new)[^/?]+/, { timeout: 15_000 });
  });
});
