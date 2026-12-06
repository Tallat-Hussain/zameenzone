import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth, requireCan } from "@/lib/api-auth";
import {
  releaseUnitReservation,
  reserveUnitAtomic,
  ReserveUnitSchema,
} from "@/modules/projects/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (body?.action === "RELEASE" && body?.unitId) {
      const { user } = await requireAuth();
      const released = await releaseUnitReservation(user, String(body.unitId));
      return ok(released);
    }
    const { user } = await requireCan("project:reserve_unit");
    const input = ReserveUnitSchema.parse(body);
    const reservation = await reserveUnitAtomic(user.id, input);
    return ok(reservation, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
