import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { searchMarketplaceListings } from "@/modules/search/service";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const num = (k: string) => {
      const v = sp.get(k);
      if (!v) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const result = await searchMarketplaceListings({
      q: sp.get("q") ?? undefined,
      purpose: sp.get("purpose") ?? undefined,
      category: sp.get("category") ?? undefined,
      subType: sp.get("subType") ?? undefined,
      city: sp.get("city") ?? undefined,
      locality: sp.get("locality") ?? undefined,
      societyId: sp.get("societyId") ?? undefined,
      minPriceRupees: num("minPrice"),
      maxPriceRupees: num("maxPrice"),
      minAreaSqFt: num("minAreaSqFt"),
      maxAreaSqFt: num("maxAreaSqFt"),
      bedrooms: num("bedrooms"),
      bathrooms: num("bathrooms"),
      condition: sp.get("condition") ?? undefined,
      verifiedOnly: sp.get("verifiedOnly") === "true",
      sellerType:
        sp.get("sellerType") === "OWNER" || sp.get("sellerType") === "AGENT"
          ? (sp.get("sellerType") as "OWNER" | "AGENT")
          : undefined,
      sort: (sp.get("sort") as "relevance" | "price_asc" | "price_desc" | "newest") ?? "relevance",
      page: Math.max(1, num("page") ?? 1),
      pageSize: Math.min(50, Math.max(1, num("pageSize") ?? 12)),
    });

    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
