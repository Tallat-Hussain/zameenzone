import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { Money } from "@/lib/money";

const WantedSchema = z.object({
  purpose: z.enum(["BUY", "RENT"]).default("BUY"),
  category: z.string().min(2),
  subType: z.string().min(2),
  city: z.string().min(2),
  locality: z.string().optional(),
  maxPriceRupees: z.number().positive(),
  minAreaSqFt: z.number().positive().optional(),
  notes: z.string().min(5).max(1000),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const ads = await db.wantedAd.findMany({
      where: { status: "ACTIVE" },
      include: { user: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    return ok(
      ads.map((a) => ({
        ...a,
        maxPriceRupees: Money.fromPaisa(a.maxPricePaisa).toWholeRupees(),
      })),
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = WantedSchema.parse(body);
    const created = await db.wantedAd.create({
      data: {
        userId: user.id,
        purpose: input.purpose,
        category: input.category,
        subType: input.subType,
        city: input.city,
        locality: input.locality ?? null,
        maxPricePaisa: Money.fromRupees(input.maxPriceRupees).paisa,
        minAreaSqFt: input.minAreaSqFt ?? null,
        notes: input.notes,
      },
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
