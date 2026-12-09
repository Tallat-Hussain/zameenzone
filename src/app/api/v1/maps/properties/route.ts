import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { spatialSearchListings } from "@/modules/gis/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const lat = sp.get("lat") ? Number(sp.get("lat")) : undefined;
    const lng = sp.get("lng") ? Number(sp.get("lng")) : undefined;
    const radiusKm = sp.get("radiusKm") ? Number(sp.get("radiusKm")) : undefined;
    const polygonGeoJson = sp.get("polygon") ?? undefined;
    const city = sp.get("city") ?? undefined;
    const purpose = sp.get("purpose") ?? undefined;

    const result = await spatialSearchListings({
      lat,
      lng,
      radiusKm,
      polygonGeoJson,
      city,
      purpose,
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
