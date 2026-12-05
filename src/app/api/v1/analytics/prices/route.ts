import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getMarketAnalytics } from "@/modules/analytics/service";

export async function GET(request: NextRequest) {
  try {
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const data = await getMarketAnalytics(city);
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}
