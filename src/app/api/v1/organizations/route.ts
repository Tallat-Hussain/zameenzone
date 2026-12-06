import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth, requireCan } from "@/lib/api-auth";
import {
  addOrganizationEmployee,
  AddEmployeeSchema,
  createBranch,
  CreateBranchSchema,
  getUserOrganizations,
  listPublicAgencies,
} from "@/modules/organizations/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    if (request.nextUrl.searchParams.get("mine") === "1") {
      const { user } = await requireAuth();
      const orgs = await getUserOrganizations(user.id);
      return ok(orgs);
    }
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const agencies = await listPublicAgencies(city);
    return ok(agencies);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    if (body?.kind === "BRANCH") {
      const input = CreateBranchSchema.parse(body);
      const { user } = await requireCan("org:manage", { organizationId: input.organizationId });
      const branch = await createBranch(user.id, input);
      return ok(branch, 201);
    }

    const input = AddEmployeeSchema.parse(body);
    const { user } = await requireCan("org:manage", { organizationId: input.organizationId });
    const member = await addOrganizationEmployee(user.id, input);
    return ok(member, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
