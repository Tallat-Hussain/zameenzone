import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import {
  addProjectUnit,
  AddProjectUnitSchema,
  createDeveloperProject,
  CreateProjectSchema,
  listProjects,
} from "@/modules/projects/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const projects = await listProjects(city);
    return ok(projects);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    if (body?.kind === "ADD_UNIT") {
      const input = AddProjectUnitSchema.parse(body);
      const unit = await addProjectUnit(user, input);
      return ok(unit, 201);
    }
    const input = CreateProjectSchema.parse(body);
    const created = await createDeveloperProject(user, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
