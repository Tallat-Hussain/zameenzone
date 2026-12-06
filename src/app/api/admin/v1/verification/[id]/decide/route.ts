import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { decideVerificationCase, OfficerDecisionSchema } from "@/modules/verification/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAdminAuth();
    const { id } = await context.params;
    const body = await request.json();
    const input = OfficerDecisionSchema.parse(body);
    const result = await decideVerificationCase(user, id, input);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
