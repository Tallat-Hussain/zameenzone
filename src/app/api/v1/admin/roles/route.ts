import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { GrantRoleSchema, requestOrApproveRoleGrant } from "@/modules/admin/service";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("admin:role_grant");
    const body = await request.json();
    const input = GrantRoleSchema.parse(body);
    const result = await requestOrApproveRoleGrant(user, input);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
