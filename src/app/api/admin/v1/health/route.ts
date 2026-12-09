import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { getAdminHealth } from "@/modules/admin/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAdminAuth();
    const health = await getAdminHealth(user);
    return ok(health);
  } catch (err) {
    return handleApiError(err);
  }
}
