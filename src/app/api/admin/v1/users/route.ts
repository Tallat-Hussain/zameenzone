import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth, requireAdminCan } from "@/lib/api-auth";
import { listUsersForAdmin, updateUserStatusByAdmin } from "@/modules/admin/service";

const UpdateUserStatusSchema = z.object({
  userId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  reason: z.string().trim().min(3).max(300),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAdminAuth();
    const search = request.nextUrl.searchParams.get("q") ?? undefined;
    const users = await listUsersForAdmin(user, search);
    return ok(users);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("admin:user_suspend", {}, { requireStepUp: true });
    const body = await request.json();
    const input = UpdateUserStatusSchema.parse(body);
    const updated = await updateUserStatusByAdmin(user, input.userId, input.status, input.reason);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
