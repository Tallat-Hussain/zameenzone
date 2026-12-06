import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { SearchEngine, SearchQueryInput } from "../interfaces";
import { ruleParseSearchQuery } from "../local/ai-provider";

const SYNONYM_MAP: Record<string, string[]> = {
  ghar: ["house", "home", "kothi", "makaan"],
  makaan: ["house", "ghar"],
  kothi: ["house", "ghar"],
  "گھر": ["house", "ghar"],
  "مکان": ["house", "ghar"],
  dukaan: ["shop", "commercial"],
  "دکان": ["shop"],
  zameen: ["plot", "land"],
  raqba: ["plot", "land"],
  "پلاٹ": ["plot"],
  "فلیٹ": ["flat", "apartment"],
  kiraya: ["rent"],
  kiraye: ["rent"],
  "کرایہ": ["rent"],
  lh: ["lahore"],
  lahor: ["lahore"],
  lhr: ["lahore"],
  "لاہور": ["lahore"],
  isb: ["islamabad"],
  "اسلام آباد": ["islamabad"],
  rwp: ["rawalpindi"],
  pindi: ["rawalpindi"],
  "راولپنڈی": ["rawalpindi"],
  khi: ["karachi"],
  "کراچی": ["karachi"],
  swl: ["sahiwal"],
  "ساہیوال": ["sahiwal"],
  mlt: ["multan"],
  "ملتان": ["multan"],
  fsd: ["faisalabad"],
  "فیصل آباد": ["faisalabad"],
  daftar: ["office"],
  "دفتر": ["office"],
};

function escapeLikePattern(value: string): string {
  return value.trim().replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const STOP_WORDS = new Set([
  "in",
  "at",
  "on",
  "for",
  "of",
  "with",
  "under",
  "below",
  "max",
  "upto",
  "tak",
  "and",
  "or",
  "the",
  "a",
  "an",
  "pkr",
  "rs",
  "rupees",
  "crore",
  "karor",
  "cr",
  "lakh",
  "lac",
  "lk",
  "bed",
  "beds",
  "bedroom",
  "bedrooms",
  "bhk",
  "kamray",
  "kamre",
]);

function expandSynonyms(term: string): string[] {
  const clean = term.toLowerCase().trim();
  if (!clean) return [];
  const out = new Set<string>([clean]);
  const syns = SYNONYM_MAP[clean];
  if (syns) {
    for (const s of syns) out.add(s.toLowerCase());
  }
  return Array.from(out);
}

function sanitizeTsToken(token: string): string {
  // Keep letters/digits/Arabic-Urdu script; strip tsquery syntax chars to guarantee SQL/tsquery safety
  return token.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, "").trim();
}

function extractRemainingKeywords(
  rawQuery: string,
  nlParsed: ReturnType<typeof ruleParseSearchQuery>,
): string[] {
  const tokens = rawQuery
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  const cityLower = nlParsed.city?.toLowerCase();
  const subTypeTokens = new Set(
    nlParsed.subType ? nlParsed.subType.toLowerCase().split("_") : [],
  );
  if (nlParsed.subType === "HOUSE") {
    ["house", "ghar", "makaan", "kothi", "bangla", "گھر", "مکان"].forEach((t) => subTypeTokens.add(t));
  } else if (nlParsed.subType === "FLAT") {
    ["flat", "apartment", "فلیٹ"].forEach((t) => subTypeTokens.add(t));
  } else if (nlParsed.subType === "RESIDENTIAL_PLOT" || nlParsed.subType === "COMMERCIAL_PLOT") {
    ["plot", "zameen", "raqba", "پلاٹ"].forEach((t) => subTypeTokens.add(t));
  } else if (nlParsed.subType === "SHOP") {
    ["shop", "dukaan", "دکان"].forEach((t) => subTypeTokens.add(t));
  } else if (nlParsed.subType === "OFFICE") {
    ["office", "daftar", "دفتر"].forEach((t) => subTypeTokens.add(t));
  }

  const purposeTokens = new Set<string>();
  if (nlParsed.purpose === "RENT") {
    ["rent", "kiraya", "kiraye", "lease", "کرایہ"].forEach((t) => purposeTokens.add(t));
  } else if (nlParsed.purpose === "SALE") {
    ["buy", "sale", "farokht", "khareed", "فروخت", "خرید"].forEach((t) => purposeTokens.add(t));
  }

  return tokens.filter((t) => {
    if (t.length < 2) return false;
    if (STOP_WORDS.has(t)) return false;
    if (/^\d+(\.\d+)?$/.test(t)) return false;
    if (cityLower && (t === cityLower || SYNONYM_MAP[t]?.includes(cityLower))) return false;
    if (subTypeTokens.has(t)) return false;
    if (purposeTokens.has(t)) return false;
    return true;
  });
}

async function resolveCityDescendants(cityInput: string): Promise<string[]> {
  const expanded = expandSynonyms(cityInput);
  const candidates = new Set<string>(expanded);

  // Resolve LocationNode hierarchy (e.g. searching a city/district includes descendant localities)
  const matchedNodes = await db.locationNode.findMany({
    where: {
      OR: expanded.map((name) => ({ name: { equals: name, mode: "insensitive" } })),
    },
    select: { id: true, name: true },
  });

  if (matchedNodes.length > 0) {
    const queue = matchedNodes.map((n) => n.id);
    const seen = new Set(queue);
    while (queue.length > 0) {
      const parentId = queue.shift()!;
      const children = await db.locationNode.findMany({
        where: { parentId },
        select: { id: true, name: true },
      });
      for (const child of children) {
        candidates.add(child.name.toLowerCase());
        if (!seen.has(child.id)) {
          seen.add(child.id);
          queue.push(child.id);
        }
      }
    }
  }

  return Array.from(candidates);
}

export class PostgresSearchEngine implements SearchEngine {
  async searchListings(input: SearchQueryInput) {
    const nlParsed = input.q ? ruleParseSearchQuery(input.q) : undefined;
    const keywordTokens = input.q && nlParsed ? extractRemainingKeywords(input.q, nlParsed) : [];
    const normalizedTerms = Array.from(
      new Set(keywordTokens.flatMap((tok) => expandSynonyms(tok))),
    );

    const conditions: Prisma.Sql[] = [
      Prisma.sql`l."status" = 'PUBLISHED'`,
      Prisma.sql`l."deletedAt" IS NULL`,
      Prisma.sql`(l."expiresAt" IS NULL OR l."expiresAt" > NOW())`,
      Prisma.sql`p."deletedAt" IS NULL`,
    ];

    const purpose = input.purpose ?? nlParsed?.purpose;
    if (purpose) {
      conditions.push(Prisma.sql`l."purpose" = ${purpose}`);
    }

    if (input.societyId) {
      conditions.push(Prisma.sql`l."societyId" = ${input.societyId}`);
    }

    if (input.category) {
      conditions.push(Prisma.sql`p."category" = ${input.category}`);
    }

    const subType = input.subType ?? nlParsed?.subType;
    if (subType) {
      conditions.push(Prisma.sql`p."subType" = ${subType}`);
    }

    const city = input.city ?? nlParsed?.city;
    if (city) {
      const cityTerms = await resolveCityDescendants(city);
      const cityClauses = cityTerms.map(
        (c) =>
          Prisma.sql`(LOWER(p."city") = ${c} OR LOWER(p."district") = ${c} OR LOWER(p."province") = ${c} OR LOWER(p."locality") = ${c})`,
      );
      if (cityClauses.length > 0) {
        conditions.push(Prisma.sql`(${Prisma.join(cityClauses, " OR ")})`);
      }
    }

    if (input.locality?.trim()) {
      const locPattern = `%${escapeLikePattern(input.locality)}%`;
      conditions.push(
        Prisma.sql`(p."locality" ILIKE ${locPattern} OR COALESCE(p."phaseName", '') ILIKE ${locPattern} OR COALESCE(p."blockName", '') ILIKE ${locPattern} OR COALESCE(s."name", '') ILIKE ${locPattern})`,
      );
    }

    if (input.phase?.trim()) {
      const phasePattern = `%${escapeLikePattern(input.phase)}%`;
      conditions.push(
        Prisma.sql`(COALESCE(p."phaseName", '') ILIKE ${phasePattern} OR COALESCE(sp."name", '') ILIKE ${phasePattern})`,
      );
    }

    if (input.block?.trim()) {
      const blockPattern = `%${escapeLikePattern(input.block)}%`;
      conditions.push(
        Prisma.sql`(COALESCE(p."blockName", '') ILIKE ${blockPattern} OR COALESCE(sb."name", '') ILIKE ${blockPattern})`,
      );
    }

    if (input.condition) {
      conditions.push(Prisma.sql`p."condition" = ${input.condition}`);
    }

    if (input.furnished !== undefined) {
      conditions.push(Prisma.sql`p."furnished" = ${input.furnished}`);
    }

    const bedrooms = input.bedrooms ?? nlParsed?.bedrooms;
    if (bedrooms !== undefined && Number.isFinite(bedrooms) && bedrooms >= 0) {
      conditions.push(Prisma.sql`p."bedrooms" >= ${bedrooms}`);
    }

    if (input.bathrooms !== undefined && Number.isFinite(input.bathrooms) && input.bathrooms >= 0) {
      conditions.push(Prisma.sql`p."bathrooms" >= ${input.bathrooms}`);
    }

    if (input.minAreaSqFt !== undefined && Number.isFinite(input.minAreaSqFt) && input.minAreaSqFt >= 0) {
      conditions.push(Prisma.sql`p."normalizedAreaSqFt" >= ${input.minAreaSqFt}`);
    }
    if (input.maxAreaSqFt !== undefined && Number.isFinite(input.maxAreaSqFt) && input.maxAreaSqFt >= 0) {
      conditions.push(Prisma.sql`p."normalizedAreaSqFt" <= ${input.maxAreaSqFt}`);
    }

    if (input.minPriceRupees !== undefined && Number.isFinite(input.minPriceRupees) && input.minPriceRupees >= 0) {
      const minPaisa = BigInt(Math.round(input.minPriceRupees * 100));
      conditions.push(Prisma.sql`l."pricePaisa" >= ${minPaisa}`);
    }

    const maxPrice = input.maxPriceRupees ?? nlParsed?.maxPriceRupees;
    if (maxPrice !== undefined && Number.isFinite(maxPrice) && maxPrice >= 0) {
      const maxPaisa = BigInt(Math.round(maxPrice * 100));
      conditions.push(Prisma.sql`l."pricePaisa" <= ${maxPaisa}`);
    }

    if (input.sellerType === "OWNER") {
      conditions.push(Prisma.sql`l."relationshipToProp" = 'OWNER'`);
    } else if (input.sellerType === "AGENT") {
      conditions.push(Prisma.sql`l."relationshipToProp" = 'AUTHORIZED_AGENT'`);
    }

    if (input.verifiedOnly) {
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "VerificationRequest" vr WHERE vr."listingId" = l."id" AND vr."status" = 'APPROVED_BADGE')`,
      );
    }

    if (input.postedWithinDays !== undefined && Number.isFinite(input.postedWithinDays) && input.postedWithinDays > 0) {
      const cutoff = new Date(Date.now() - input.postedWithinDays * 24 * 60 * 60 * 1000);
      conditions.push(Prisma.sql`COALESCE(l."publishedAt", l."createdAt") >= ${cutoff}`);
    }

    const cleanedAmenities = (input.amenities ?? []).map((am) => am.trim()).filter(Boolean);
    if (cleanedAmenities.length > 0) {
      const amenityClauses = cleanedAmenities.map((am) => {
        const pattern = `%${escapeLikePattern(am)}%`;
        return Prisma.sql`p."amenitiesJson" ILIKE ${pattern}`;
      });
      const joinOp = input.amenitiesMode === "OR" ? " OR " : " AND ";
      conditions.push(Prisma.sql`(${Prisma.join(amenityClauses, joinOp)})`);
    }

    if (
      input.bounds &&
      Number.isFinite(input.bounds.minLat) &&
      Number.isFinite(input.bounds.maxLat) &&
      Number.isFinite(input.bounds.minLng) &&
      Number.isFinite(input.bounds.maxLng)
    ) {
      const { minLat, maxLat, minLng, maxLng } = input.bounds;
      conditions.push(
        Prisma.sql`p."latitude" IS NOT NULL AND p."longitude" IS NOT NULL AND p."latitude" BETWEEN ${minLat} AND ${maxLat} AND p."longitude" BETWEEN ${minLng} AND ${maxLng}`,
      );
    }

    if (
      input.lat !== undefined &&
      input.lng !== undefined &&
      input.radiusKm !== undefined &&
      Number.isFinite(input.lat) &&
      Number.isFinite(input.lng) &&
      Number.isFinite(input.radiusKm) &&
      input.radiusKm > 0
    ) {
      const latDelta = input.radiusKm / 110.574;
      const lngDelta = input.radiusKm / (111.32 * Math.max(0.1, Math.cos((input.lat * Math.PI) / 180)));
      conditions.push(
        Prisma.sql`p."latitude" IS NOT NULL AND p."longitude" IS NOT NULL AND p."latitude" BETWEEN ${input.lat - latDelta} AND ${input.lat + latDelta} AND p."longitude" BETWEEN ${input.lng - lngDelta} AND ${input.lng + lngDelta}`,
      );
      conditions.push(
        Prisma.sql`(6371.0 * acos(LEAST(1.0, GREATEST(-1.0, cos(radians(${input.lat})) * cos(radians(p."latitude")) * cos(radians(p."longitude") - radians(${input.lng})) + sin(radians(${input.lat})) * sin(radians(p."latitude")))))) <= ${input.radiusKm}`,
      );
    }

    // Full-text (tsvector) + pg_trgm fuzzy matching for remaining free-text tokens
    let rankExpr = Prisma.sql`0::float`;
    if (keywordTokens.length > 0) {
      const perTokenClauses: Prisma.Sql[] = [];
      const allTsTerms: string[] = [];

      for (const tok of keywordTokens) {
        const syns = expandSynonyms(tok)
          .map(sanitizeTsToken)
          .filter((s) => s.length >= 2);
        if (syns.length === 0) continue;

        const tsOrQuery = syns.map((s) => `${s}:*`).join(" | ");
        allTsTerms.push(...syns.map((s) => `${s}:*`));

        const likePattern = `%${escapeLikePattern(tok)}%`;
        perTokenClauses.push(
          Prisma.sql`(
            l."searchVector" @@ to_tsquery('simple', ${tsOrQuery})
            OR word_similarity(${tok}, l."title") > 0.35
            OR word_similarity(${tok}, p."locality") > 0.35
            OR word_similarity(${tok}, p."city") > 0.4
            OR l."title" ILIKE ${likePattern}
            OR l."description" ILIKE ${likePattern}
            OR p."locality" ILIKE ${likePattern}
            OR COALESCE(s."name", '') ILIKE ${likePattern}
          )`,
        );
      }

      if (perTokenClauses.length > 0) {
        conditions.push(Prisma.sql`(${Prisma.join(perTokenClauses, " AND ")})`);
      }

      if (allTsTerms.length > 0) {
        const rankQuery = allTsTerms.join(" | ");
        rankExpr = Prisma.sql`ts_rank(l."searchVector", to_tsquery('simple', ${rankQuery}))`;
      }
    } else if (
      input.q?.trim() &&
      !nlParsed?.city &&
      !nlParsed?.purpose &&
      !nlParsed?.subType &&
      nlParsed?.maxPriceRupees === undefined &&
      nlParsed?.bedrooms === undefined
    ) {
      const rawLike = `%${escapeLikePattern(input.q)}%`;
      conditions.push(
        Prisma.sql`(l."title" ILIKE ${rawLike} OR l."description" ILIKE ${rawLike} OR p."locality" ILIKE ${rawLike})`,
      );
    }

    const whereSql = Prisma.join(conditions, " AND ");

    let orderBySql: Prisma.Sql;
    switch (input.sort) {
      case "price_asc":
        orderBySql = Prisma.sql`l."pricePaisa" ASC, l."createdAt" DESC`;
        break;
      case "price_desc":
        orderBySql = Prisma.sql`l."pricePaisa" DESC, l."createdAt" DESC`;
        break;
      case "newest":
        orderBySql = Prisma.sql`l."publishedAt" DESC NULLS LAST, l."createdAt" DESC`;
        break;
      case "area_asc":
        orderBySql = Prisma.sql`p."normalizedAreaSqFt" ASC, l."createdAt" DESC`;
        break;
      case "area_desc":
        orderBySql = Prisma.sql`p."normalizedAreaSqFt" DESC, l."createdAt" DESC`;
        break;
      default:
        orderBySql =
          keywordTokens.length > 0
            ? Prisma.sql`l."isSponsored" DESC, (${rankExpr}) DESC, l."publishedAt" DESC NULLS LAST, l."createdAt" DESC`
            : Prisma.sql`l."isSponsored" DESC, l."publishedAt" DESC NULLS LAST, l."createdAt" DESC`;
        break;
    }

    const offset = (input.page - 1) * input.pageSize;

    const countRows = await db.$queryRaw<Array<{ cnt: bigint }>>`
      SELECT COUNT(DISTINCT l."id")::bigint AS cnt
      FROM "Listing" l
      JOIN "Property" p ON p."id" = l."propertyId"
      LEFT JOIN "Society" s ON s."id" = l."societyId"
      LEFT JOIN "PlotPolygon" pp ON pp."id" = l."plotId"
      LEFT JOIN "SocietyPhase" sp ON sp."id" = pp."phaseId"
      LEFT JOIN "SocietyBlock" sb ON sb."id" = pp."blockId"
      WHERE ${whereSql}
    `;
    const total = Number(countRows[0]?.cnt ?? 0n);

    const idRows = await db.$queryRaw<Array<{ id: string }>>`
      SELECT l."id"
      FROM "Listing" l
      JOIN "Property" p ON p."id" = l."propertyId"
      LEFT JOIN "Society" s ON s."id" = l."societyId"
      LEFT JOIN "PlotPolygon" pp ON pp."id" = l."plotId"
      LEFT JOIN "SocietyPhase" sp ON sp."id" = pp."phaseId"
      LEFT JOIN "SocietyBlock" sb ON sb."id" = pp."blockId"
      WHERE ${whereSql}
      ORDER BY ${orderBySql}
      LIMIT ${input.pageSize}
      OFFSET ${offset}
    `;

    return {
      ids: idRows.map((r) => r.id),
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
