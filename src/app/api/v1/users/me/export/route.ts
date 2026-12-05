import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { exportPersonalData } from "@/modules/users/service";

export async function POST() {
  try {
    const { user } = await requireCan("privacy:export_self");
    const result = await exportPersonalData(user.id);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
