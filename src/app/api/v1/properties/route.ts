import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { toSquareFeet } from "@/lib/units";
import { AREA_UNITS, MARLA_STANDARDS, PROPERTY_CATEGORIES, PROPERTY_SUBTYPES } from "@/lib/constants";

const CreatePropertySchema = z.object({
  category: z.enum(PROPERTY_CATEGORIES),
  subType: z.enum(PROPERTY_SUBTYPES),
  province: z.string().min(2),
  district: z.string().min(2),
  city: z.string().min(2),
  locality: z.string().min(2),
  areaValue: z.number().positive(),
  areaUnit: z.enum(AREA_UNITS),
  marlaStandardSqFt: z
    .number()
    .refine((v) => (MARLA_STANDARDS as readonly number[]).includes(v))
    .default(225),
  bedrooms: z.number().int().min(0).default(0),
  bathrooms: z.number().int().min(0).default(0),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const category = request.nextUrl.searchParams.get("category") ?? undefined;
    const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(request.nextUrl.searchParams.get("pageSize") ?? 20)));

    const where = {
      deletedAt: null,
      ...(city ? { city: { contains: city } } : {}),
      ...(category ? { category } : {}),
      listings: { some: { status: "PUBLISHED" } },
    };

    const [total, items] = await Promise.all([
      db.property.count({ where }),
      db.property.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          category: true,
          subType: true,
          province: true,
          district: true,
          city: true,
          locality: true,
          areaValue: true,
          areaUnit: true,
          normalizedAreaSqFt: true,
          bedrooms: true,
          bathrooms: true,
          createdAt: true,
        },
      }),
    ]);

    return ok({ items, total, page, pageSize });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = CreatePropertySchema.parse(body);
    const property = await db.property.create({
      data: {
        ownerId: user.id,
        category: input.category,
        subType: input.subType,
        province: input.province,
        district: input.district,
        city: input.city,
        locality: input.locality,
        areaValue: input.areaValue,
        areaUnit: input.areaUnit,
        marlaStandardSqFt: input.marlaStandardSqFt,
        normalizedAreaSqFt: toSquareFeet(input.areaValue, input.areaUnit, input.marlaStandardSqFt),
        bedrooms: input.bedrooms,
        bathrooms: input.bathrooms,
      },
    });
    return ok(property, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
