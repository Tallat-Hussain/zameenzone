import { NextRequest, NextResponse } from "next/server";
import { buildOpenApiSpec } from "@/lib/openapi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format");
  const accept = request.headers.get("accept") ?? "";
  const origin = request.nextUrl.origin;
  const spec = buildOpenApiSpec(origin);

  if (format === "json" || accept.includes("application/json")) {
    return NextResponse.json(spec);
  }

  const paths = Object.entries(spec.paths);
  const rowsHtml = paths
    .map(([pathKey, methods]) =>
      Object.entries(methods)
        .map(([method, op]) => {
          const badgeColor =
            method === "get"
              ? "#0284c7"
              : method === "post"
                ? "#0b4f3e"
                : method === "patch"
                  ? "#c4872c"
                  : "#dc2626";
          const opObj = op as { tags?: string[]; summary?: string };
          return `<tr>
            <td><span style="background:${badgeColor};color:#fff;padding:2px 8px;border-radius:4px;font-weight:700;font-size:12px;text-transform:uppercase">${method}</span></td>
            <td><code>/api/v1${pathKey}</code></td>
            <td>${opObj.tags?.join(", ") ?? ""}</td>
            <td>${opObj.summary ?? ""}</td>
          </tr>`;
        })
        .join(""),
    )
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ZAMEENZONE API Docs (OpenAPI 3.1)</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8faf9; color: #0f172a; }
    header { background: #0b4f3e; color: #fff; padding: 24px 32px; }
    main { max-width: 1040px; margin: 24px auto; padding: 0 20px; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
    th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    th { background: #f1f5f9; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
    .btn { display: inline-block; margin-top: 8px; background: #c4872c; color: #fff; padding: 6px 12px; border-radius: 6px; text-decoration: none; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <header>
    <h1 style="margin:0;font-size:22px">ZAMEENZONE REST API v1 (OpenAPI 3.1)</h1>
    <p style="margin:6px 0 0;opacity:.9;font-size:14px">Standard envelope: <code>{ success: true, data }</code> or <code>{ success: false, error: { code, message, details } }</code></p>
    <a class="btn" href="/api/docs?format=json">Download OpenAPI 3.1 JSON</a>
  </header>
  <main>
    <table>
      <thead><tr><th>Method</th><th>Endpoint</th><th>Tag</th><th>Summary</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
