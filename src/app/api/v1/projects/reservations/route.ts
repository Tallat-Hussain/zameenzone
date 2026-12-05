import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { reserveUnitAtomic, ReserveUnitSchema } from "@/modules/projects/service";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("project:reserve_unit");
    const body = await request.json();
    const input = ReserveUnitSchema.parse(body);
    const reservation = await reserveUnitAtomic(user.id, input);
    return ok(reservation, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
