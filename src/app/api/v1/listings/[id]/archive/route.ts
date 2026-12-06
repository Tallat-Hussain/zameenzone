import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { transitionListingAction } from "@/modules/listings/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const action =
      body?.action === "SOLD_RENTED" || body?.action === "WITHDRAWN"
        ? body.action
        : "ARCHIVED";
    const result = await transitionListingAction(user, id, action);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
