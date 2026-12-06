import { getEnv } from "@/lib/env";
import { AiProvider, AiValuationInput, AiValuationOutput } from "../interfaces";

const MODEL_VERSION = "ZameenZone-AVM-v1.0-rule";
const MIN_COMPARABLES = 3;

export class HybridAiProvider implements AiProvider {
  async estimateValuation(input: AiValuationInput): Promise<AiValuationOutput> {
    const disclaimer =
      "AI estimate, not an official valuation. Indicative asking-price comparison only; does not guarantee market price or investment returns.";

    if (input.comparables.length < MIN_COMPARABLES || input.areaSqFt <= 0) {
      return {
        status: "INSUFFICIENT_DATA",
        estimatePaisa: null,
        rangeLowPaisa: null,
        rangeHighPaisa: null,
        comparablesCount: input.comparables.length,
        modelVersion: MODEL_VERSION,
        factors: [
          `Only ${input.comparables.length} comparable active listings found (minimum ${MIN_COMPARABLES} required)`,
        ],
        disclaimer,
      };
    }

    const ratesPerSqFt = input.comparables
      .filter((c) => c.areaSqFt > 0)
      .map((c) => Number(c.pricePaisa) / c.areaSqFt)
      .sort((a, b) => a - b);

    const midIdx = Math.floor(ratesPerSqFt.length / 2);
    const medianRatePaisa =
      ratesPerSqFt.length % 2 === 1
        ? ratesPerSqFt[midIdx]!
        : (ratesPerSqFt[midIdx - 1]! + ratesPerSqFt[midIdx]!) / 2;

    const bedroomAdj = input.bedrooms >= 5 ? 1.04 : input.bedrooms >= 3 ? 1.0 : 0.96;
    const estimatePaisa = BigInt(Math.round(medianRatePaisa * input.areaSqFt * bedroomAdj));
    const rangeLowPaisa = (estimatePaisa * 90n) / 100n;
    const rangeHighPaisa = (estimatePaisa * 110n) / 100n;

    return {
      status: "COMPLETED",
      estimatePaisa,
      rangeLowPaisa,
      rangeHighPaisa,
      comparablesCount: input.comparables.length,
      modelVersion: MODEL_VERSION,
      factors: [
        `Median comparable price/sq.ft in ${input.city}${input.locality ? ` (${input.locality})` : ""}`,
        `Subject area: ${Math.round(input.areaSqFt)} sq ft`,
        `Comparable sample size: ${input.comparables.length} active asking listings`,
        `Bedrooms adjustment factor: ${bedroomAdj.toFixed(2)}x`,
      ],
      disclaimer,
    };
  }

  async parseNaturalLanguageSearch(query: string) {
    const apiKey = getEnv().GEMINI_API_KEY;
    if (apiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Extract JSON {city, purpose (SALE|RENT), subType (HOUSE|FLAT|RESIDENTIAL_PLOT|COMMERCIAL_PLOT|SHOP|OFFICE), maxPriceRupees, bedrooms, keywords[]} from Pakistan real estate search query: "${query.slice(0, 300)}". Reply JSON only.`,
                    },
                  ],
                },
              ],
            }),
          },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          const match = rawText.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]);
            return {
              city: typeof parsed.city === "string" ? parsed.city : undefined,
              purpose: typeof parsed.purpose === "string" ? parsed.purpose : undefined,
              subType: typeof parsed.subType === "string" ? parsed.subType : undefined,
              maxPriceRupees: typeof parsed.maxPriceRupees === "number" ? parsed.maxPriceRupees : undefined,
              bedrooms: typeof parsed.bedrooms === "number" ? parsed.bedrooms : undefined,
              keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
            };
          }
        }
      } catch {
        // Fallback seamlessly to deterministic rule parser
      }
    }

    return ruleParseSearchQuery(query);
  }

  async generateListingDescription(input: {
    title: string;
    city: string;
    locality: string;
    subType: string;
    purpose: string;
    areaLabel: string;
    bedrooms: number;
    bathrooms: number;
    amenities: string[];
  }) {
    const apiKey = getEnv().GEMINI_API_KEY;
    if (apiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Write a factual, concise property listing description in JSON {"en":"...","ur":"..."} for: ${JSON.stringify(input)}. Do NOT promise or guarantee investment returns.`,
                    },
                  ],
                },
              ],
            }),
          },
        );
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          const match = rawText.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]);
            if (typeof parsed.en === "string" && typeof parsed.ur === "string") {
              return { en: parsed.en, ur: parsed.ur, source: "GEMINI" as const };
            }
          }
        }
      } catch {
        // Fall through to deterministic description
      }
    }

    const amenityText = input.amenities.length > 0 ? ` Key features include ${input.amenities.join(", ")}.` : "";
    const roomText =
      input.bedrooms > 0 ? ` It offers ${input.bedrooms} bedrooms and ${input.bathrooms} bathrooms.` : "";

    const en = `${input.title} — ${input.areaLabel} ${input.subType.toLowerCase().replace(/_/g, " ")} available for ${input.purpose.toLowerCase()} in ${input.locality}, ${input.city}.${roomText}${amenityText} Contact the verified poster or agency to schedule a site visit. (Illustrative details; verify documents independently.)`;

    const ur = `${input.title} — ${input.locality}، ${input.city} میں ${input.areaLabel} رقبے پر مشتمل پراپرٹی ${input.purpose === "RENT" ? "کرایہ" : "فروخت"} کے لیے دستیاب ہے۔${input.bedrooms > 0 ? ` ${input.bedrooms} بیڈرومز اور ${input.bathrooms} باتھ رومز شامل ہیں۔` : ""} وزٹ کے لیے رابطہ کریں۔`;

    return { en, ur, source: "RULE_BASED" as const };
  }
}

export function ruleParseSearchQuery(query: string) {
  const lower = query.toLowerCase();
  const cityAliases: Array<[RegExp, string]> = [
    [/\b(sahiwal|swl)\b|ساہیوال/, "Sahiwal"],
    [/\b(lahore|lahor|lhr)\b|لاہور/, "Lahore"],
    [/\b(islamabad|isb)\b|اسلام\s*آباد/, "Islamabad"],
    [/\b(rawalpindi|pindi|rwp)\b|راولپنڈی/, "Rawalpindi"],
    [/\b(multan|mlt)\b|ملتان/, "Multan"],
    [/\b(faisalabad|fsd)\b|فیصل\s*آباد/, "Faisalabad"],
    [/\b(karachi|khi)\b|کراچی/, "Karachi"],
    [/\b(peshawar)\b|پشاور/, "Peshawar"],
    [/\b(quetta)\b|کوئٹہ/, "Quetta"],
    [/\b(gujranwala)\b|گوجرانوالہ/, "Gujranwala"],
    [/\b(sialkot)\b|سیالکوٹ/, "Sialkot"],
  ];
  const matchedCity = cityAliases.find(([re]) => re.test(lower))?.[1];

  let purpose: string | undefined;
  if (/\b(rent|kiraya|kiraye|lease)\b|کرایہ/.test(lower)) purpose = "RENT";
  else if (/\b(buy|sale|farokht|khareed)\b|فروخت|خرید/.test(lower)) purpose = "SALE";

  let subType: string | undefined;
  if (/\b(house|ghar|makaan|kothi|bangla)\b|گھر|مکان/.test(lower)) subType = "HOUSE";
  else if (/\b(flat|apartment)\b|فلیٹ/.test(lower)) subType = "FLAT";
  else if (/\b(commercial plot)\b/.test(lower)) subType = "COMMERCIAL_PLOT";
  else if (/\b(plot|zameen|raqba)\b|پلاٹ/.test(lower)) subType = "RESIDENTIAL_PLOT";
  else if (/\b(shop|dukaan)\b|دکان/.test(lower)) subType = "SHOP";
  else if (/\b(office|daftar)\b|دفتر/.test(lower)) subType = "OFFICE";

  let maxPriceRupees: number | undefined;
  const croreMatch = lower.match(/(?:under|below|max|upto|tak|<)?\s*(\d+(?:\.\d+)?)\s*(?:crore|karor|cr)/i);
  const lakhMatch = lower.match(/(?:under|below|max|upto|tak|<)?\s*(\d+(?:\.\d+)?)\s*(?:lakh|lac|lk)/i);
  if (croreMatch) maxPriceRupees = Math.round(parseFloat(croreMatch[1]!) * 10_000_000);
  else if (lakhMatch) maxPriceRupees = Math.round(parseFloat(lakhMatch[1]!) * 100_000);

  const bedMatch = lower.match(/(\d+)\s*(?:bed|bedroom|bhk|kamray|kamre)/i);
  const bedrooms = bedMatch ? parseInt(bedMatch[1]!, 10) : undefined;

  const keywords = lower
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  return {
    city: matchedCity,
    purpose,
    subType,
    maxPriceRupees,
    bedrooms,
    keywords,
  };
}
