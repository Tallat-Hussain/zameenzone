import { NextRequest } from "next/server";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { getEnv } from "@/lib/env";
import { getAdapters } from "@/adapters/registry";
import { processPaymentWebhook } from "@/modules/billing/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    if (getEnv().NODE_ENV === "production") {
      return fail("FORBIDDEN", "Sandbox simulator disabled in production", 403);
    }
    await requireAuth();
    const rawBody = await request.text();
    const signature = getAdapters().paymentGateway.signWebhookPayload(rawBody);
    const result = await processPaymentWebhook(rawBody, signature);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
