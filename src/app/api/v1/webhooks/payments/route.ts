import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { processPaymentWebhook } from "@/modules/billing/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-zameenzone-signature") ?? "";
    const result = await processPaymentWebhook(rawBody, signature);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
