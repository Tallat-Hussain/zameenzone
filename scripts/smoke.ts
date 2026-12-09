/**
 * Post-deployment live smoke check for public or admin ZAMEENZONE deployments.
 * Usage:
 *   npm run smoke -- https://zameenzone.pk
 *   npm run smoke -- https://admin.zameenzone.pk --surface=admin --prod
 */
const args = process.argv.slice(2);
const targetArg = args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:3000";
const baseUrl = targetArg.replace(/\/$/, "");
const surface = args.includes("--surface=admin") ? "admin" : "public";
const isProd = args.includes("--prod");

interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

async function runCheck(
  name: string,
  fn: () => Promise<{ ok: boolean; detail: string }>,
): Promise<CheckResult> {
  try {
    const r = await fn();
    return { name, ...r };
  } catch (err) {
    return { name, ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

async function main() {
  const checks: CheckResult[] = [];

  if (surface === "public") {
    checks.push(
      await runCheck("GET /api/v1/health", async () => {
        const res = await fetch(`${baseUrl}/api/v1/health`);
        const json = (await res.json().catch(() => null)) as { success?: boolean; data?: { status?: string } } | null;
        return {
          ok: res.status === 200 && Boolean(json?.success),
          detail: `HTTP ${res.status} status=${json?.data?.status ?? "unknown"}`,
        };
      }),
    );

    checks.push(
      await runCheck("GET /en & /ur pages + stylesheet", async () => {
        const [enRes, urRes] = await Promise.all([fetch(`${baseUrl}/en`), fetch(`${baseUrl}/ur`)]);
        const enHtml = await enRes.text();
        const hasCss = /\/_next\/static\/.*\.css/.test(enHtml);
        return {
          ok: enRes.status === 200 && urRes.status === 200 && hasCss && enHtml.length > 500,
          detail: `en=${enRes.status}, ur=${urRes.status}, cssLinked=${hasCss}`,
        };
      }),
    );

    checks.push(
      await runCheck("GET /api/v1/search", async () => {
        const res = await fetch(`${baseUrl}/api/v1/search?purpose=SALE&page=1`);
        const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
        return {
          ok: res.status === 200 && Boolean(json?.success),
          detail: `HTTP ${res.status}`,
        };
      }),
    );

    checks.push(
      await runCheck("Surface Isolation: /api/admin/v1/overview returns 404 on public", async () => {
        const res = await fetch(`${baseUrl}/api/admin/v1/overview`);
        return { ok: res.status === 404, detail: `HTTP ${res.status}` };
      }),
    );

    if (isProd) {
      checks.push(
        await runCheck("Prod Security: /api/v1/dev/outbox returns 404", async () => {
          const res = await fetch(`${baseUrl}/api/v1/dev/outbox`);
          return { ok: res.status === 404, detail: `HTTP ${res.status}` };
        }),
      );
    }
  } else {
    checks.push(
      await runCheck("GET /api/admin/v1/health", async () => {
        const res = await fetch(`${baseUrl}/api/admin/v1/health`);
        const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
        return { ok: res.status === 200 && Boolean(json?.success), detail: `HTTP ${res.status}` };
      }),
    );

    checks.push(
      await runCheck("GET /en/admin/login", async () => {
        const res = await fetch(`${baseUrl}/en/admin/login`);
        const html = await res.text();
        return { ok: res.status === 200 && html.length > 500, detail: `HTTP ${res.status}` };
      }),
    );

    checks.push(
      await runCheck("Surface Isolation: /api/v1/search returns 404 on admin", async () => {
        const res = await fetch(`${baseUrl}/api/v1/search`);
        return { ok: res.status === 404, detail: `HTTP ${res.status}` };
      }),
    );
  }

  for (const c of checks) {
    console.log(`${c.ok ? "PASS" : "FAIL"} | ${c.name} -> ${c.detail}`);
  }

  if (checks.some((c) => !c.ok)) {
    process.exit(1);
  }
  console.log("All smoke checks passed.");
}

main().catch((err) => {
  console.error("Smoke check crashed:", err);
  process.exit(1);
});
