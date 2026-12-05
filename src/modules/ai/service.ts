import { z } from "zod";
import { db } from "@/lib/db";
import { getAdapters } from "@/adapters/registry";
import { Money } from "@/lib/money";
import { AREA_UNITS, PROPERTY_CATEGORIES, PROPERTY_SUBTYPES } from "@/lib/constants";
import { toSquareFeet } from "@/lib/units";

export const ValuationRequestSchema = z.object({
  city: z.string().trim().min(2),
  locality: z.string().trim().optional(),
  category: z.enum(PROPERTY_CATEGORIES).default("RESIDENTIAL"),
  subType: z.enum(PROPERTY_SUBTYPES).default("HOUSE"),
  areaValue: z.number().positive(),
  areaUnit: z.enum(AREA_UNITS).default("MARLA"),
  marlaStandardSqFt: z.number().default(225),
  bedrooms: z.number().int().min(0).default(3),
});

export async function runAvmValuation(userId: string | null, input: z.infer<typeof ValuationRequestSchema>) {
  const areaSqFt = toSquareFeet(input.areaValue, input.areaUnit, input.marlaStandardSqFt);
  const now = new Date();

  const comparables = await db.listing.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      purpose: "SALE",
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      property: {
        city: { contains: input.city },
        subType: input.subType,
        ...(input.locality ? { locality: { contains: input.locality } } : {}),
        normalizedAreaSqFt: { gte: areaSqFt * 0.5, lte: areaSqFt * 1.8 },
      },
    },
    include: { property: true },
    take: 40,
  });

  const aiResult = await getAdapters().aiProvider.estimateValuation({
    city: input.city,
    locality: input.locality,
    category: input.category,
    subType: input.subType,
    areaSqFt,
    bedrooms: input.bedrooms,
    comparables: comparables.map((c) => ({
      pricePaisa: c.pricePaisa,
      areaSqFt: c.property.normalizedAreaSqFt,
      city: c.property.city,
      locality: c.property.locality,
      subType: c.property.subType,
    })),
  });

  const saved = await db.valuationReport.create({
    data: {
      userId,
      city: input.city,
      locality: input.locality ?? null,
      category: input.category,
      subType: input.subType,
      areaSqFt,
      bedrooms: input.bedrooms,
      status: aiResult.status,
      estimatePaisa: aiResult.estimatePaisa,
      rangeLowPaisa: aiResult.rangeLowPaisa,
      rangeHighPaisa: aiResult.rangeHighPaisa,
      comparablesCount: aiResult.comparablesCount,
      modelVersion: aiResult.modelVersion,
      factorsJson: JSON.stringify(aiResult.factors),
      disclaimer: aiResult.disclaimer,
    },
  });

  return {
    id: saved.id,
    status: saved.status,
    city: saved.city,
    locality: saved.locality,
    areaSqFt: Math.round(saved.areaSqFt),
    estimate: aiResult.estimatePaisa ? Money.fromPaisa(aiResult.estimatePaisa).toApiJson() : null,
    estimateFormatted: aiResult.estimatePaisa ? Money.fromPaisa(aiResult.estimatePaisa).formatPakistani("en") : null,
    rangeLow: aiResult.rangeLowPaisa ? Money.fromPaisa(aiResult.rangeLowPaisa).toApiJson() : null,
    rangeHigh: aiResult.rangeHighPaisa ? Money.fromPaisa(aiResult.rangeHighPaisa).toApiJson() : null,
    rangeFormatted:
      aiResult.rangeLowPaisa && aiResult.rangeHighPaisa
        ? `${Money.fromPaisa(aiResult.rangeLowPaisa).formatPakistani("en")} – ${Money.fromPaisa(aiResult.rangeHighPaisa).formatPakistani("en")}`
        : null,
    comparablesCount: saved.comparablesCount,
    modelVersion: saved.modelVersion,
    generatedAt: saved.createdAt.toISOString(),
    factors: aiResult.factors,
    disclaimer: saved.disclaimer,
  };
}
