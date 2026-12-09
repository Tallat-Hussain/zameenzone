import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { getAdminOverview } from "@/modules/admin/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAdminAuth();
    const data = await getAdminOverview(user);
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}
