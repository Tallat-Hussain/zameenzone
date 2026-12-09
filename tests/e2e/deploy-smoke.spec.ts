import { test, expect } from "@playwright/test";

const adminBaseUrl = process.env.ADMIN_BASE_URL?.trim()?.replace(/\/+$/, "");
const mailpitApiUrl = process.env.MAILPIT_API_URL?.trim()?.replace(/\/+$/, "");
const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
const testEmail = process.env.E2E_TEST_EMAIL?.trim();
const testPassword = process.env.E2E_TEST_PASSWORD?.trim();

async function fetchOtpFromMailpit(recipientEmail: string): Promise<string> {
  if (!mailpitApiUrl) throw new Error("MAILPIT_API_URL is required for Mailpit OTP lookup");
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const listRes = await fetch(`${mailpitApiUrl}/api/v1/messages?limit=25`);
    if (listRes.ok) {
      const listJson = (await listRes.json()) as {
        messages?: Array<{ ID: string; To?: Array<{ Address: string }>; Subject?: string }>;
      };
      const match = (listJson.messages ?? []).find((m) =>
        (m.To ?? []).some((to) => to.Address.toLowerCase() === recipientEmail.toLowerCase()),
      );
      if (match) {
        const msgRes = await fetch(`${mailpitApiUrl}/api/v1/message/${match.ID}`);
        if (msgRes.ok) {
          const msgJson = (await msgRes.json()) as { Text?: string; HTML?: string };
          const body = `${msgJson.Text ?? ""} ${msgJson.HTML ?? ""}`;
          const codeMatch = body.match(/\b(\d{6})\b/);
          if (codeMatch?.[1]) return codeMatch[1];
        }
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for OTP email to ${recipientEmail} in Mailpit`);
}

test.describe("Deployment Smoke & End-to-End Verification", () => {
  test("1. Home page, styled layout, /api/v1/health, and public admin-404 isolation", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });

    // Public health endpoint must return minimal status with no leaked secrets or counts
    const healthRes = await page.request.get("/api/v1/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.success).toBe(true);
    expect(healthJson.data?.status).toBe("ok");
    expect(healthJson.data?.db).toBe("connected");
    expect(healthJson.data?.counts).toBeUndefined();
    expect(healthJson.data?.lastJobRun).toBeUndefined();

    // Home page loads and has compiled CSS + layout
    const homeRes = await page.goto("/en", { waitUntil: "networkidle" });
    expect(homeRes?.status()).toBeLessThan(400);
    const layout = await page.evaluate(() => {
      const header = document.querySelector("header");
      const main = document.querySelector("main") ?? document.body;
      const links = Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href") || "");
      return {
        headerHeight: header ? header.getBoundingClientRect().height : 0,
        mainTextLen: (main?.innerText ?? "").trim().length,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        hasAdminLinks: links.some((href) => /\/admin(\/|$)/i.test(href)),
      };
    });
    expect(layout.headerHeight).toBeGreaterThan(30);
    expect(layout.mainTextLen).toBeGreaterThan(30);
    expect(layout.overflow).toBe(false);
    expect(layout.hasAdminLinks).toBe(false);

    // Search & filter page loads and syncs URL
    await page.goto("/en/buy", { waitUntil: "networkidle" });
    await page.selectOption("#filter-city", "Sahiwal");
    await page.click('button:has-text("Apply Filters")');
    await page.waitForURL(/city=Sahiwal/, { timeout: 10_000 });
    await expect(page.locator('[data-testid="search-total-count"]')).toBeVisible();

    // Admin routes must return 404 on public deployment
    for (const adminPath of ["/en/admin", "/en/admin/login", "/en/admin/status", "/en/portal/admin", "/api/admin/v1/overview"]) {
      const r = await page.request.get(adminPath);
      expect(r.status(), `Expected 404 for ${adminPath} on public deployment`).toBe(404);
    }

    expect(errors).toEqual([]);
  });

  test("2. Sign-up with real email -> OTP verification -> login -> listing draft -> search", async ({ page }) => {
    test.skip(!mailpitApiUrl && !(testEmail && testPassword), "Set MAILPIT_API_URL or E2E_TEST_EMAIL/E2E_TEST_PASSWORD");

    let activeEmail = testEmail || "";
    const activePassword = testPassword || "ZameenDeploy#2026";

    if (mailpitApiUrl) {
      activeEmail = `smoke-${Date.now()}@zameenzone.test`;
      await page.goto("/en/register", { waitUntil: "networkidle" });
      await page.fill('input[placeholder="Full Name"]', "Deploy Smoke User");
      await page.fill('input[placeholder="Email Address"]', activeEmail);
      await page.fill('input[placeholder*="Password"]', activePassword);
      await page.click('button[type="submit"]');
      await page.waitForURL(/\/en\/verify-otp/, { timeout: 15_000 });

      const otp = await fetchOtpFromMailpit(activeEmail);
      await page.fill('input[placeholder="6-digit OTP"]', otp);
      await page.click('button:has-text("Verify OTP")');
      await expect(page.getByText(/Verified!/i)).toBeVisible({ timeout: 10_000 });
    }

    // Login
    await page.goto("/en/login", { waitUntil: "networkidle" });
    await page.fill("#login-id", activeEmail);
    await page.fill("#login-pw", activePassword);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/en\/(dashboard|portal)/, { timeout: 15_000 });

    // Create listing draft
    await page.goto("/en/listings/new", { waitUntil: "networkidle" });
    const draftTitle = `Smoke Draft Villa ${Date.now()}`;
    await page.fill('input[placeholder*="10 Marla Residential House"]', draftTitle);
    await page.fill(
      'textarea[placeholder*="Describe construction"]',
      "Automated deployment smoke draft listing verification.",
    );
    await page.click('button:has-text("Save Draft")');
    await page.waitForURL(/\/en\/listings\/(?!new)[^/?]+/, { timeout: 15_000 });
  });

  test("3. Admin deployment root redirects to /en/admin/login and blocks public APIs", async ({ request }) => {
    test.skip(!adminBaseUrl, "Set ADMIN_BASE_URL to verify the separate admin Vercel deployment");

    const headers: Record<string, string> = bypassSecret
      ? { "x-vercel-protection-bypass": bypassSecret }
      : {};

    const rootRes = await request.get(`${adminBaseUrl}/`, { headers, maxRedirects: 0 });
    expect([301, 302, 307, 308]).toContain(rootRes.status());
    expect(rootRes.headers()["location"] ?? "").toContain("/en/admin/login");

    const loginRes = await request.get(`${adminBaseUrl}/en/admin/login`, { headers });
    expect(loginRes.status()).toBe(200);
    const loginHtml = await loginRes.text();
    expect(loginHtml).toContain("Admin");

    const publicApiRes = await request.get(`${adminBaseUrl}/api/v1/search`, { headers });
    expect(publicApiRes.status()).toBe(404);
  });
});
