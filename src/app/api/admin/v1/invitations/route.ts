import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAdminAuth, requireAdminCan } from "@/lib/api-auth";
import {
  inviteStaffMember,
  InviteStaffSchema,
  listStaffInvitations,
  revokeStaffInvitation,
} from "@/modules/admin/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAdminAuth();
    const list = await listStaffInvitations(user);
    return ok(list);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("admin:role_grant", {}, { requireStepUp: true });
    const body = await request.json();
    const input = InviteStaffSchema.parse(body);
    const res = await inviteStaffMember(user, input);
    return ok(res, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("admin:role_grant", {}, { requireStepUp: true });
    const id = request.nextUrl.searchParams.get("id");
    if (!id) throw new AppError("VALIDATION_ERROR", "id query parameter required", 400);
    const res = await revokeStaffInvitation(user, id);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
