import { db } from "@/lib/db";

const MIN_SAMPLE_SIZE = 3; // FR-ANA-014: Suppress unreliable statistics below threshold

export async function getMarketAnalytics(city?: string) {
  const [indices, activeListings] = await Promise.all([
    db.marketIndex.findMany({
      where: city ? { city: { contains: city } } : undefined,
      orderBy: [{ city: "asc" }, { year: "asc" }],
    }),
    db.listing.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        ...(city ? { property: { city: { contains: city } } } : {}),
      },
      include: { property: true },
    }),
  ]);

  const cityGroups = new Map<
    string,
    { salePricesPerSqFt: number[]; rentPricesMonthly: number[]; saleCount: number; rentCount: number }
  >();

  for (const l of activeListings) {
    const c = l.property.city;
    const grp = cityGroups.get(c) ?? {
      salePricesPerSqFt: [],
      rentPricesMonthly: [],
      saleCount: 0,
      rentCount: 0,
    };
    const rupees = Number(l.pricePaisa) / 100;
    if (l.purpose === "SALE" && l.property.normalizedAreaSqFt > 0) {
      grp.salePricesPerSqFt.push(rupees / l.property.normalizedAreaSqFt);
      grp.saleCount++;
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
        note: `Suppressed: fewer than ${MIN_SAMPLE_SIZE} sale samples (FR-ANA-014)`,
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
      note: "Computed from active asking listings (not completed deed registries)",
    };
  });

  return {
    indices,
    cityStats,
    methodology:
      "Asking Price Index (base 2021 = 100, illustrative demo series) and active listing price/sq.ft averages. Statistics with sample size < 3 are suppressed per FR-ANA-014.",
    isDemoNotice: "Demo / Illustrative market index data — not official transaction evidence.",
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
