import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { searchPlots } from "@/modules/gis/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const plots = await searchPlots({
      societyId: sp.get("societyId") ?? undefined,
      plotNumber: sp.get("plotNumber") ?? undefined,
      plotType: sp.get("plotType") ?? undefined,
      layoutStatus: sp.get("layoutStatus") ?? undefined,
    });
    return ok(
      plots.map((p) => ({
        ...p,
        listings: p.listings.map((l) => ({
          id: l.id,
          listingCode: l.listingCode,
          title: l.title,
          priceRupees: Math.round(Number(l.pricePaisa) / 100),
        })),
      })),
    );
  } catch (err) {
    return handleApiError(err);
  }
}
