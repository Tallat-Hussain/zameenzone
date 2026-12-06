import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { getMyProfile, updateMyProfile, UpdateProfileSchema } from "@/modules/users/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const profile = await getMyProfile(user.id);
    return ok(profile);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = UpdateProfileSchema.parse(body);
    const updated = await updateMyProfile(user.id, input);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
