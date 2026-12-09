import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { AREA_UNITS, AreaUnit } from "@/lib/constants";
import { parsePakistaniPriceInput } from "@/lib/money";
import { toSquareFeet } from "@/lib/units";
import { searchMarketplaceListings } from "@/modules/search/service";

const VALID_SORTS = new Set(["relevance", "price_asc", "price_desc", "newest", "area_asc", "area_desc"]);

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const str = (k: string) => {
      const v = sp.get(k)?.trim();
      return v ? v : undefined;
    };
    const num = (k: string) => {
      const v = sp.get(k)?.trim();
      if (!v) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const rawUnit = str("areaUnit")?.toUpperCase();
    const areaUnit: AreaUnit = AREA_UNITS.includes(rawUnit as AreaUnit) ? (rawUnit as AreaUnit) : "MARLA";
    const rawStd = num("marlaStandard");
    const marlaStandard = rawStd === 225 || rawStd === 250 || rawStd === 272.25 ? rawStd : 225;

    let minAreaSqFt = num("minAreaSqFt");
    const minArea = num("minArea");
    if (minAreaSqFt === undefined && minArea !== undefined && minArea > 0) {
      minAreaSqFt = toSquareFeet(minArea, areaUnit, marlaStandard);
    }

    let maxAreaSqFt = num("maxAreaSqFt");
    const maxArea = num("maxArea");
    if (maxAreaSqFt === undefined && maxArea !== undefined && maxArea > 0) {
      maxAreaSqFt = toSquareFeet(maxArea, areaUnit, marlaStandard);
    }

    const rawAmenities = sp
      .getAll("amenities")
      .flatMap((v) => v.split(","))
      .map((s) => s.trim())
      .filter(Boolean);

    const furnishedParam = str("furnished");
    const furnished = furnishedParam === "true" ? true : furnishedParam === "false" ? false : undefined;

    const minLat = num("minLat");
    const maxLat = num("maxLat");
    const minLng = num("minLng");
    const maxLng = num("maxLng");
    const bounds =
      minLat !== undefined && maxLat !== undefined && minLng !== undefined && maxLng !== undefined
        ? { minLat, maxLat, minLng, maxLng }
        : undefined;

    const rawSort = str("sort") ?? "relevance";
    const sort = VALID_SORTS.has(rawSort)
      ? (rawSort as "relevance" | "price_asc" | "price_desc" | "newest" | "area_asc" | "area_desc")
      : "relevance";

    const result = await searchMarketplaceListings({
      q: str("q"),
      purpose: str("purpose"),
      category: str("category"),
      subType: str("subType"),
      city: str("city"),
      locality: str("locality"),
      societyId: str("societyId"),
      phase: str("phase"),
      block: str("block"),
      minPriceRupees: parsePakistaniPriceInput(str("minPrice")),
      maxPriceRupees: parsePakistaniPriceInput(str("maxPrice")),
      minAreaSqFt,
      maxAreaSqFt,
      bedrooms: num("bedrooms"),
      bathrooms: num("bathrooms"),
      furnished,
      condition: str("condition"),
      verifiedOnly: sp.get("verifiedOnly") === "true",
      postedWithinDays: num("postedWithinDays"),
      sellerType:
        str("sellerType") === "OWNER" || str("sellerType") === "AGENT"
          ? (str("sellerType") as "OWNER" | "AGENT")
          : undefined,
      amenities: rawAmenities.length > 0 ? rawAmenities : undefined,
      amenitiesMode: str("amenitiesMode")?.toUpperCase() === "OR" ? "OR" : "AND",
      bounds,
      lat: num("lat"),
      lng: num("lng"),
      radiusKm: num("radiusKm"),
      sort,
      page: Math.max(1, Math.floor(num("page") ?? 1)),
      pageSize: Math.min(50, Math.max(1, Math.floor(num("pageSize") ?? 12))),
    });

    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
