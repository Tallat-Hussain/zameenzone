import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { listPublicAgencies } from "@/modules/organizations/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const agencies = await listPublicAgencies(city);
    return ok(agencies);
  } catch (err) {
    return handleApiError(err);
  }
}
