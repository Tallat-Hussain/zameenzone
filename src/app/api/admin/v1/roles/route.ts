import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { GrantRoleSchema, requestOrApproveRoleGrant } from "@/modules/admin/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("admin:role_grant", {}, { requireStepUp: true });
    const body = await request.json();
    const input = GrantRoleSchema.parse(body);
    const res = await requestOrApproveRoleGrant(user, input);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
