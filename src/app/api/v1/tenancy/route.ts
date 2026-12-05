import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { createTenancy, CreateTenancySchema, getLandlordPortfolio } from "@/modules/tenancy/service";

export async function GET() {
  try {
    const { user } = await requireCan("tenancy:manage");
    const portfolio = await getLandlordPortfolio(user.id);
    return ok(portfolio);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("tenancy:manage");
    const body = await request.json();
    if (body?.kind === "MAINTENANCE") {
      const m = await db.maintenanceRequest.create({
        data: {
          tenancyId: String(body.tenancyId),
          title: String(body.title),
          description: String(body.description || "Maintenance request"),
          provider: body.provider ? String(body.provider) : null,
          costPaisa: BigInt(Math.round(Number(body.costRupees || 0) * 100)),
        },
      });
      return ok(m, 201);
    }
    if (body?.kind === "PAY_RENT") {
      const updated = await db.rentSchedule.update({
        where: { id: String(body.scheduleId) },
        data: { status: "PAID", paidAt: new Date() },
      });
      return ok(updated);
    }
    const input = CreateTenancySchema.parse(body);
    const created = await createTenancy(user.id, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
