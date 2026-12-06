import { db } from "@/lib/db";

const MIN_SAMPLE_SIZE = 3; // FR-ANA-014: Suppress unreliable statistics below threshold

export async function getMarketAnalytics(city?: string) {
  const now = new Date();
  const activeListings = await db.listing.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      ...(city ? { property: { city: { contains: city, mode: "insensitive" } } } : {}),
    },
    include: { property: true },
    orderBy: { publishedAt: "asc" },
  });

  const cityGroups = new Map<
    string,
    {
      salePricesPerSqFt: number[];
      rentPricesMonthly: number[];
      saleCount: number;
      rentCount: number;
      byPeriod: Map<string, number[]>;
    }
  >();

  for (const l of activeListings) {
    const c = l.property.city;
    const grp = cityGroups.get(c) ?? {
      salePricesPerSqFt: [],
      rentPricesMonthly: [],
      saleCount: 0,
      rentCount: 0,
      byPeriod: new Map<string, number[]>(),
    };
    const rupees = Number(l.pricePaisa) / 100;
    if (l.purpose === "SALE" && l.property.normalizedAreaSqFt > 0) {
      const ppsf = rupees / l.property.normalizedAreaSqFt;
      grp.salePricesPerSqFt.push(ppsf);
      grp.saleCount++;
      const d = l.publishedAt ?? l.createdAt;
      const period = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const arr = grp.byPeriod.get(period) ?? [];
      arr.push(ppsf);
      grp.byPeriod.set(period, arr);
    } else if (l.purpose === "RENT") {
      grp.rentPricesMonthly.push(rupees);
      grp.rentCount++;
    }
    cityGroups.set(c, grp);
  }

  const cityStats = Array.from(cityGroups.entries()).map(([cityName, grp]) => {
    const sampleSize = grp.saleCount + grp.rentCount;
    if (grp.saleCount < MIN_SAMPLE_SIZE) {
      return {
        city: cityName,
        sampleSize,
        suppressed: true,
        avgPricePerSqFt: null,
        avgMonthlyRent: null,
        estimatedYieldPct: null,
        note: `Not enough data yet (minimum ${MIN_SAMPLE_SIZE} active sale listings required, FR-ANA-014).`,
      };
    }
    const avgPpsf =
      grp.salePricesPerSqFt.reduce((a, b) => a + b, 0) / grp.salePricesPerSqFt.length;
    const avgRent =
      grp.rentPricesMonthly.length >= 1
        ? grp.rentPricesMonthly.reduce((a, b) => a + b, 0) / grp.rentPricesMonthly.length
        : null;
    const estYield =
      avgRent !== null ? Math.round(((avgRent * 12) / (avgPpsf * 2250)) * 10000) / 100 : null;

    return {
      city: cityName,
      sampleSize,
      suppressed: false,
      avgPricePerSqFt: Math.round(avgPpsf),
      avgMonthlyRent: avgRent !== null ? Math.round(avgRent) : null,
      estimatedYieldPct: estYield,
      note: "Computed strictly from live active asking listings (not completed deed registries).",
    };
  });

  // Build real time-series index only for cities meeting MIN_SAMPLE_SIZE
  const indices: Array<{ city: string; period: string; avgPricePerSqFt: number; sampleSize: number }> = [];
  for (const [cityName, grp] of cityGroups.entries()) {
    if (grp.saleCount < MIN_SAMPLE_SIZE) continue;
    for (const [period, vals] of Array.from(grp.byPeriod.entries()).sort(([a], [b]) => a.localeCompare(b))) {
      if (vals.length === 0) continue;
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      indices.push({
        city: cityName,
        period,
        avgPricePerSqFt: Math.round(avg),
        sampleSize: vals.length,
      });
    }
  }

  const hasEnoughData = cityStats.some((c) => !c.suppressed);

  return {
    hasEnoughData,
    minSampleSize: MIN_SAMPLE_SIZE,
    indices,
    cityStats,
    methodology:
      "Computed live from active published asking listings. Cities with fewer than 3 sale samples are suppressed per FR-ANA-014.",
    emptyMessage: hasEnoughData
      ? null
      : "Not enough data yet. City indices and averages appear once at least 3 active sale listings exist in a city.",
  };
}

export async function getConfigurableTaxRates() {
  const cfg = await db.systemConfig.findUnique({ where: { key: "calculator_tax_rates" } });
  const defaults = {
    stampDutyPct: 2,
    cvtPct: 1,
    tmaFeePct: 1,
    filerAdvanceTaxPct: 3,
    nonFilerAdvanceTaxPct: 10.5,
    cgtPct: 15,
    agentCommissionPct: 2,
    constructionRatePerSqFt: 4800,
    isIllustrativeDefault: true,
  };
  if (!cfg) return defaults;
  try {
    return { ...defaults, ...JSON.parse(cfg.valueJson) };
  } catch {
    return defaults;
  }
}
