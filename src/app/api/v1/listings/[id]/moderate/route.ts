import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { ModerateListingSchema } from "@/modules/listings/validators";
import { moderateListing } from "@/modules/listings/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const input = ModerateListingSchema.parse(body);
    const result = await moderateListing(user, id, input);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
