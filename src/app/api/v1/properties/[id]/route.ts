import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const property = await db.property.findUnique({
      where: { id },
      select: {
        id: true,
        category: true,
        subType: true,
        province: true,
        district: true,
        city: true,
        locality: true,
        latitude: true,
        longitude: true,
        areaValue: true,
        areaUnit: true,
        marlaStandardSqFt: true,
        normalizedAreaSqFt: true,
        bedrooms: true,
        bathrooms: true,
        condition: true,
        ownershipType: true,
        possessionStatus: true,
        listings: {
          where: { status: "PUBLISHED" },
          select: { id: true, listingCode: true, title: true, purpose: true },
        },
      },
    });
    if (!property) throw new AppError("NOT_FOUND", "Property not found", 404);
    return ok(property);
  } catch (err) {
    return handleApiError(err);
  }
}
