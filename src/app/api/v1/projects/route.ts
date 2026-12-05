import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { createDeveloperProject, CreateProjectSchema, listProjects } from "@/modules/projects/service";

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
    const input = CreateProjectSchema.parse(body);
    const created = await createDeveloperProject(user, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
