import { test, expect, APIRequestContext } from "@playwright/test";
import { authenticator } from "otplib";

const DEMO_PW = "Zameen@2026!";
const STAFF_TOTP_SECRET = "JBSWY3DPEHPK3PXP";

async function apiLogin(
  request: APIRequestContext,
  identifier: string,
  password: string,
  totpCode?: string,
) {
  return request.post("/api/v1/auth/login", {
    data: { identifier, password, ...(totpCode ? { totpCode } : {}) },
  });
}

test.describe("ZAMEENZONE End-to-End & Security Flows (TC-001..TC-020)", () => {
  test("Public routes render styled layout in English & Urdu RTL with zero console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    const publicRoutes = [
      "/en",
      "/ur",
      "/en/buy",
      "/en/rent",
      "/en/projects",
      "/en/plot-finder",
      "/en/tools",
      "/en/invest",
      "/en/listings/ZS-2026-000125",
      "/en/login",
    ];

    for (const route of publicRoutes) {
      const res = await page.goto(route, { waitUntil: "networkidle" });
      expect(res?.status()).toBeLessThan(400);

      const layoutCheck = await page.evaluate(() => {
        const header = document.querySelector("header");
        const main = document.querySelector("main");
        const footer = document.querySelector("footer");
        const btn = document.querySelector("button, a[class*='bg-[#0B4F3E]']");
        const hStyle = header ? getComputedStyle(header) : null;
        const bStyle = btn ? getComputedStyle(btn) : null;
        const totalRules = Array.from(document.styleSheets).reduce((acc, s) => {
          try {
            return acc + s.cssRules.length;
          } catch {
            return acc;
          }
        }, 0);
        return {
          hasHeader: Boolean(header && header.getBoundingClientRect().height > 0),
          hasMain: Boolean(main && main.getBoundingClientRect().height > 0 && main.innerText.trim().length > 0),
          hasFooter: Boolean(footer && footer.getBoundingClientRect().height > 0),
          headerBg: hStyle?.backgroundColor ?? "rgba(0, 0, 0, 0)",
          btnPaddingTop: parseFloat(bStyle?.paddingTop ?? "0"),
          btnPaddingLeft: parseFloat(bStyle?.paddingLeft ?? "0"),
          totalCssRules: totalRules,
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      });

      expect(layoutCheck.hasHeader, `${route} missing visible header`).toBe(true);
      expect(layoutCheck.hasMain, `${route} missing visible main content`).toBe(true);
      expect(layoutCheck.hasFooter, `${route} missing visible footer`).toBe(true);
      expect(layoutCheck.headerBg, `${route} header has transparent bg`).not.toBe("rgba(0, 0, 0, 0)");
      expect(layoutCheck.btnPaddingTop + layoutCheck.btnPaddingLeft, `${route} button has zero padding`).toBeGreaterThan(0);
      expect(layoutCheck.totalCssRules, `${route} stylesheet missing compiled rules`).toBeGreaterThan(20);
      expect(layoutCheck.overflowX, `${route} has horizontal overflow`).toBe(false);
    }

    await page.goto("/ur", { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(errors).toEqual([]);
  });

  test("TC-001 & TC-002: Register account, receive OTP in outbox, reject invalid OTP, verify valid OTP", async ({ page, request }) => {
    const email = `e2e-${Date.now()}@zameenzone.pk`;

    await page.goto("/en/register");
    await page.getByPlaceholder("Full Name").fill("E2E Test Buyer");
    await page.getByPlaceholder("Email Address").fill(email);
    await page.getByPlaceholder("Password (min 8 chars, 1 upper, 1 digit)").fill(DEMO_PW);
    await page.getByRole("button", { name: /Register/i }).click();

    await page.waitForURL(/\/en\/verify-otp/);

    // TC-002: invalid OTP rejected
    const badOtp = await request.post("/api/v1/auth/verify-otp", {
      data: { target: email, purpose: "REGISTER_EMAIL", code: "000000" },
    });
    expect(badOtp.status()).toBe(400);

    // Fetch real OTP from sandbox /api/v1/dev/outbox
    const outboxRes = await request.get(`/api/v1/dev/outbox?recipient=${encodeURIComponent(email)}`);
    const outboxJson = await outboxRes.json();
    const bodyText: string = outboxJson.data[0].body;
    const match = bodyText.match(/(\d{6})/);
    expect(match).not.toBeNull();

    await page.getByPlaceholder("6-digit OTP").fill(match![1]!);
    await page.getByRole("button", { name: /Verify OTP/i }).click();
    await expect(page.getByText(/Verified!/i)).toBeVisible();
  });

  test("TC-003, TC-004, TC-005, TC-006, TC-007, TC-016: Listing lifecycle, self-approval block, unauthorized edit denied, search & SQL safety", async ({ request }) => {
    // Login as seller
    const sRes = await apiLogin(request, "seller@zameenzone.pk", DEMO_PW);
    expect(sRes.ok()).toBe(true);

    // TC-003: incomplete property rejected
    const badCreate = await request.post("/api/v1/listings", {
      data: { category: "RESIDENTIAL", subType: "HOUSE", purpose: "SALE", title: "Bad", priceRupees: -5 },
    });
    expect(badCreate.status()).toBe(400);

    // Create valid listing
    const uniqueTitle = `E2E Verified 10 Marla Villa ${Date.now()}`;
    const createRes = await request.post("/api/v1/listings", {
      data: {
        category: "RESIDENTIAL",
        subType: "HOUSE",
        purpose: "SALE",
        title: uniqueTitle,
        description: "Spacious newly constructed residential house in Farid Town Sahiwal.",
        priceRupees: 25_000_000,
        areaValue: 10,
        areaUnit: "MARLA",
        marlaStandardSqFt: 225,
        province: "Punjab",
        district: "Sahiwal",
        city: "Sahiwal",
        locality: "Farid Town",
        latitude: 30.6682,
        longitude: 73.1114,
        bedrooms: 5,
        bathrooms: 6,
        relationshipToProp: "OWNER",
        authorityDeclared: true,
        submitImmediately: true,
      },
    });
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()).data;

    // BR-011: Seller cannot self-approve own listing
    const selfMod = await request.post(`/api/v1/listings/${created.id}/moderate`, {
      data: { decision: "APPROVE" },
    });
    expect(selfMod.status()).toBe(403);

    // TC-005: Unauthorized user (customer) cannot edit seller's listing
    await apiLogin(request, "customer@zameenzone.pk", DEMO_PW);
    const unauthPatch = await request.patch(`/api/v1/listings/${created.id}`, {
      data: { title: "Hijacked Title" },
    });
    expect(unauthPatch.status()).toBe(403);

    // TC-019: Staff without MFA denied
    const staffNoMfa = await apiLogin(request, "verifier@zameenzone.pk", DEMO_PW);
    expect(staffNoMfa.status()).toBe(403);

    // Login as verifier WITH valid TOTP
    const code = authenticator.generate(STAFF_TOTP_SECRET);
    const vLogin = await apiLogin(request, "verifier@zameenzone.pk", DEMO_PW, code);
    expect(vLogin.ok()).toBe(true);

    // TC-006: Verifier approves listing -> searchable
    const modRes = await request.post(`/api/v1/listings/${created.id}/moderate`, {
      data: { decision: "APPROVE", reason: "E2E approved" },
    });
    expect(modRes.ok()).toBe(true);
    expect((await modRes.json()).data.status).toBe("PUBLISHED");

    // TC-004: City and price search finds it
    const searchRes = await request.get(
      `/api/v1/search?purpose=SALE&city=Sahiwal&maxPrice=30000000&q=${encodeURIComponent(uniqueTitle)}`,
    );
    const searchJson = await searchRes.json();
    expect(searchJson.data.items.some((i: { id: string }) => i.id === created.id)).toBe(true);

    // TC-007: Expired listing is excluded from active search
    const expSearch = await request.get("/api/v1/search?purpose=SALE&pageSize=50");
    const expJson = await expSearch.json();
    expect(expJson.data.items.every((i: { status: string }) => i.status === "PUBLISHED")).toBe(true);

    // TC-016: SQL-like syntax input safely handled
    const sqlRes = await request.get(`/api/v1/search?q=${encodeURIComponent("'; DROP TABLE listings; --")}`);
    expect(sqlRes.ok()).toBe(true);
  });

  test("TC-008, TC-010, TC-014, TC-015, TC-018: Security gates, cross-agency isolation, polygon search & AVM insufficient data", async ({ request }) => {
    // TC-018: Unauthenticated protected API call denied
    await request.post("/api/v1/auth/logout");
    const unauth = await request.get("/api/v1/users/me");
    expect(unauth.status()).toBe(401);

    // TC-010: Cross-agency CRM access denied
    await apiLogin(request, "agent1@zameenzone.pk", DEMO_PW);
    const orgsRes = await request.get("/api/v1/agents");
    const orgs = (await orgsRes.json()).data;
    const org2 = orgs.find((o: { name: string }) => o.name.includes("Lahore Meridian"));
    const crossCrm = await request.get(`/api/v1/crm?organizationId=${org2.id}`);
    expect(crossCrm.status()).toBe(403);

    // TC-008: Malicious upload (EICAR / PE executable) blocked
    const eicarBuf = Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*");
    const uploadRes = await request.post("/api/v1/media/upload", {
      multipart: {
        file: { name: "evil.jpg", mimeType: "image/jpeg", buffer: eicarBuf },
      },
    });
    expect(uploadRes.status()).toBe(400);

    // TC-014: Polygon search inside Sahiwal returns eligible published results
    const polygon = JSON.stringify({
      type: "Polygon",
      coordinates: [[[73.08, 30.64], [73.15, 30.64], [73.15, 30.7], [73.08, 30.7], [73.08, 30.64]]],
    });
    const polyRes = await request.get(`/api/v1/maps/properties?polygon=${encodeURIComponent(polygon)}`);
    const polyJson = await polyRes.json();
    expect(polyRes.ok()).toBe(true);
    expect(polyJson.data.total).toBeGreaterThan(0);

    // TC-015: Unsupported valuation returns INSUFFICIENT_DATA
    const valRes = await request.post("/api/v1/valuations", {
      data: {
        city: "Gwadar",
        category: "INDUSTRIAL",
        subType: "FACTORY",
        areaValue: 10,
        areaUnit: "KANAL",
        bedrooms: 0,
      },
    });
    const valJson = await valRes.json();
    expect(valRes.ok()).toBe(true);
    expect(valJson.data.status).toBe("INSUFFICIENT_DATA");
  });

  test("Enquiry, messaging & OpenAPI docs verification", async ({ request }) => {
    await apiLogin(request, "customer@zameenzone.pk", DEMO_PW);
    const listRes = await request.get("/api/v1/listings?pageSize=1");
    const listing = (await listRes.json()).data.items[0];

    const enqRes = await request.post("/api/v1/enquiries", {
      data: {
        listingId: listing.id,
        senderName: "Bilal Ahmed",
        senderEmail: "customer@zameenzone.pk",
        message: "E2E enquiry verification message",
      },
    });
    expect(enqRes.status()).toBe(201);
    const enqData = (await enqRes.json()).data;
    if (enqData.conversationId) {
      const msgRes = await request.post("/api/v1/messages", {
        data: { conversationId: enqData.conversationId, body: "Follow-up secure message" },
      });
      expect(msgRes.status()).toBe(201);
    }

    const docsRes = await request.get("/api/docs?format=json");
    expect(docsRes.ok()).toBe(true);
    const spec = await docsRes.json();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/listings"]).toBeDefined();
  });
});
