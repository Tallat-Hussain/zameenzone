import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { requestAccountDeletion } from "@/modules/users/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("privacy:delete_self");
    const body = await request.json().catch(() => ({}));
    const reason = typeof body?.reason === "string" ? body.reason : undefined;
    const result = await requestAccountDeletion(user.id, reason);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
