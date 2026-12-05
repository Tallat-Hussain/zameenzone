import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getEnv().NEXT_PUBLIC_APP_URL;
  const staticPaths = [
    "/en",
    "/ur",
    "/en/buy",
    "/en/rent",
    "/en/projects",
    "/en/plot-finder",
    "/en/agents",
    "/en/societies",
    "/en/invest",
    "/en/tools",
    "/en/tools/valuation",
    "/en/news",
  ];

  const listings = await db.listing
    .findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      select: { id: true, updatedAt: true },
      take: 100,
    })
    .catch(() => []);

  return [
    ...staticPaths.map((p) => ({
      url: `${baseUrl}${p}`,
      lastModified: new Date(),
    })),
    ...listings.map((l) => ({
      url: `${baseUrl}/en/listings/${l.id}`,
      lastModified: l.updatedAt,
    })),
  ];
}
