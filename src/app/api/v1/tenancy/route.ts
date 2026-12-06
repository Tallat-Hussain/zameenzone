import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import {
  createMaintenanceRequest,
  createTenancy,
  CreateTenancySchema,
  getLandlordPortfolio,
  markRentSchedulePaid,
  settleSecurityDeposit,
} from "@/modules/tenancy/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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
      const m = await createMaintenanceRequest(user.id, {
        tenancyId: String(body.tenancyId ?? ""),
        title: String(body.title ?? ""),
        description: body.description ? String(body.description) : undefined,
        provider: body.provider ? String(body.provider) : undefined,
        costRupees: Number(body.costRupees || 0),
      });
      return ok(m, 201);
    }
    if (body?.kind === "PAY_RENT") {
      const updated = await markRentSchedulePaid(user.id, String(body.scheduleId ?? ""));
      return ok(updated);
    }
    if (body?.kind === "RELEASE_DEPOSIT") {
      const settled = await settleSecurityDeposit(
        user.id,
        String(body.depositId ?? ""),
        Number(body.deductionRupees || 0),
      );
      return ok(settled);
    }
    const input = CreateTenancySchema.parse(body);
    const created = await createTenancy(user.id, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
