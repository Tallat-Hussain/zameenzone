import { db } from "@/lib/db";
import { getAdapters } from "@/adapters/registry";
import { SearchQueryInput } from "@/adapters/interfaces";
import { toListingApiDto } from "@/modules/listings/service";

export async function searchMarketplaceListings(input: SearchQueryInput) {
  const engine = getAdapters().searchEngine;
  const result = await engine.searchListings(input);

  if (result.ids.length === 0) {
    return {
      items: [],
      total: result.total,
      page: input.page,
      pageSize: input.pageSize,
      parsedQuery: result.parsedQuery,
    };
  }

  const rows = await db.listing.findMany({
    where: { id: { in: result.ids } },
    include: {
      property: true,
      media: { orderBy: { sortOrder: "asc" }, take: 3 },
      verifications: { where: { status: "APPROVED_BADGE" }, select: { targetLevel: true, status: true } },
    },
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  const items = result.ids
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => toListingApiDto(r));

  return {
    items,
    total: result.total,
    page: input.page,
    pageSize: input.pageSize,
    parsedQuery: result.parsedQuery,
  };
}

export async function getSimilarListings(listingId: string, limit = 4) {
  const source = await db.listing.findUnique({
    where: { id: listingId },
    include: { property: true },
  });
  if (!source) return [];

  const now = new Date();
  const rows = await db.listing.findMany({
    where: {
      id: { not: source.id },
      status: "PUBLISHED",
      deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      purpose: source.purpose,
      property: {
        city: source.property.city,
        category: source.property.category,
      },
    },
    include: {
      property: true,
      media: { take: 1 },
      verifications: { where: { status: "APPROVED_BADGE" }, select: { targetLevel: true, status: true } },
    },
    take: limit,
    orderBy: { publishedAt: "desc" },
  });

  return rows.map(toListingApiDto);
}
