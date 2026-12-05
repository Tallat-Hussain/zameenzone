import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { SearchEngine, SearchQueryInput } from "../interfaces";
import { ruleParseSearchQuery } from "./ai-provider";

const SYNONYM_MAP: Record<string, string[]> = {
  ghar: ["house", "home", "kothi", "makaan"],
  makaan: ["house", "ghar"],
  "گھر": ["house", "ghar"],
  "مکان": ["house", "ghar"],
  dukaan: ["shop", "commercial"],
  "دکان": ["shop"],
  zameen: ["plot", "land"],
  raqba: ["plot", "land"],
  "پلاٹ": ["plot"],
  "فلیٹ": ["flat", "apartment"],
  kiraya: ["rent"],
  "کرایہ": ["rent"],
  lahor: ["lahore"],
  lhr: ["lahore"],
  isb: ["islamabad"],
  rwp: ["rawalpindi"],
  khi: ["karachi"],
  swl: ["sahiwal"],
  mlt: ["multan"],
  fsd: ["faisalabad"],
};

function expandTerms(rawQuery?: string): string[] {
  if (!rawQuery) return [];
  const words = rawQuery
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set<string>();
  for (const w of words) {
    out.add(w);
    const syns = SYNONYM_MAP[w];
    if (syns) {
      for (const s of syns) out.add(s);
    }
  }
  return Array.from(out);
}

export class LocalSqlSearchEngine implements SearchEngine {
  async searchListings(input: SearchQueryInput) {
    const nlParsed = input.q ? ruleParseSearchQuery(input.q) : undefined;
    const normalizedTerms = expandTerms(input.q);

    const now = new Date();
    const where: Prisma.ListingWhereInput = {
      status: "PUBLISHED",
      deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    };

    const purpose = input.purpose ?? nlParsed?.purpose;
    if (purpose) where.purpose = purpose;

    if (input.societyId) where.societyId = input.societyId;

    const propertyFilter: Prisma.PropertyWhereInput = { deletedAt: null };
    if (input.category) propertyFilter.category = input.category;
    const subType = input.subType ?? nlParsed?.subType;
    if (subType) propertyFilter.subType = subType;

    const city = input.city ?? nlParsed?.city;
    if (city) {
      const cityAliases = SYNONYM_MAP[city.toLowerCase()] ?? [city];
      propertyFilter.city = { in: [city, ...cityAliases, city.toUpperCase(), city.toLowerCase()] };
      // Case-insensitive match via contains for SQLite portability
      propertyFilter.city = { contains: cityAliases[0] ?? city };
    }

    if (input.locality) {
      propertyFilter.locality = { contains: input.locality };
    }
    if (input.condition) {
      propertyFilter.condition = input.condition;
    }
    if (input.bedrooms !== undefined || nlParsed?.bedrooms !== undefined) {
      propertyFilter.bedrooms = { gte: input.bedrooms ?? nlParsed?.bedrooms ?? 0 };
    }
    if (input.bathrooms !== undefined) {
      propertyFilter.bathrooms = { gte: input.bathrooms };
    }
    if (input.minAreaSqFt !== undefined || input.maxAreaSqFt !== undefined) {
      propertyFilter.normalizedAreaSqFt = {
        ...(input.minAreaSqFt !== undefined ? { gte: input.minAreaSqFt } : {}),
        ...(input.maxAreaSqFt !== undefined ? { lte: input.maxAreaSqFt } : {}),
      };
    }

    where.property = propertyFilter;

    const maxPrice = input.maxPriceRupees ?? nlParsed?.maxPriceRupees;
    if (input.minPriceRupees !== undefined || maxPrice !== undefined) {
      where.pricePaisa = {
        ...(input.minPriceRupees !== undefined
          ? { gte: BigInt(Math.round(input.minPriceRupees * 100)) }
          : {}),
        ...(maxPrice !== undefined ? { lte: BigInt(Math.round(maxPrice * 100)) } : {}),
      };
    }

    if (input.sellerType === "OWNER") {
      where.relationshipToProp = "OWNER";
    } else if (input.sellerType === "AGENT") {
      where.relationshipToProp = "AUTHORIZED_AGENT";
    }

    if (input.verifiedOnly) {
      where.verifications = { some: { status: "APPROVED_BADGE" } };
    }

    if (normalizedTerms.length > 0 && !nlParsed?.city && !nlParsed?.subType && !nlParsed?.maxPriceRupees) {
      where.AND = [
        {
          OR: normalizedTerms.flatMap((t) => [
            { title: { contains: t } },
            { description: { contains: t } },
            { property: { locality: { contains: t } } },
            { property: { city: { contains: t } } },
          ]),
        },
      ];
    }

    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      input.sort === "price_asc"
        ? [{ pricePaisa: "asc" }]
        : input.sort === "price_desc"
          ? [{ pricePaisa: "desc" }]
          : input.sort === "newest"
            ? [{ publishedAt: "desc" }, { createdAt: "desc" }]
            : [{ isSponsored: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }];

    const [total, rows] = await Promise.all([
      db.listing.count({ where }),
      db.listing.findMany({
        where,
        orderBy,
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        select: { id: true },
      }),
    ]);

    return {
      ids: rows.map((r) => r.id),
      total,
      parsedQuery: {
        normalizedTerms,
        inferredCity: nlParsed?.city,
        inferredMaxPrice: nlParsed?.maxPriceRupees,
        inferredCategory: nlParsed?.subType,
      },
    };
  }
}
