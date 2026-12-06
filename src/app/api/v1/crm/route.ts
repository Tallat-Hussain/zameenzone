import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import {
  createCrmLead,
  CreateLeadSchema,
  getOrgCrmDashboard,
  transitionCrmLead,
  TransitionLeadSchema,
} from "@/modules/crm/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const orgId =
      request.nextUrl.searchParams.get("organizationId") ??
      user.roles.find((r) => r.organizationId)?.organizationId;
    if (!orgId) throw new AppError("ORG_REQUIRED", "organizationId is required", 400);
    const data = await getOrgCrmDashboard(user, orgId);
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = CreateLeadSchema.parse(body);
    const lead = await createCrmLead(user, input);
    return ok(lead, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const leadId = String(body.leadId || "");
    if (!leadId) throw new AppError("VALIDATION_ERROR", "leadId is required", 400);
    const input = TransitionLeadSchema.parse(body);
    const updated = await transitionCrmLead(user, leadId, input);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
