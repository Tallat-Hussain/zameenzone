import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { getAdapters } from "@/adapters/registry";

const DescribeSchema = z.object({
  title: z.string().min(3),
  city: z.string().min(2),
  locality: z.string().min(2),
  subType: z.string().min(2),
  purpose: z.string().min(2),
  areaLabel: z.string().min(1),
  bedrooms: z.number().int().min(0).default(0),
  bathrooms: z.number().int().min(0).default(0),
  amenities: z.array(z.string()).default([]),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    await requireAuth();
    const body = await request.json();
    const input = DescribeSchema.parse(body);
    const result = await getAdapters().aiProvider.generateListingDescription(input);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
