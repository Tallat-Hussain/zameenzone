import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { toggleFavorite } from "@/modules/engagement/service";
import { toListingApiDto } from "@/modules/listings/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const [favorites, collections] = await Promise.all([
      db.favorite.findMany({
        where: { userId: user.id },
        include: { listing: { include: { property: true, media: { take: 1 }, verifications: true } } },
        orderBy: { createdAt: "desc" },
      }),
      db.collection.findMany({
        where: { userId: user.id },
        include: { items: { include: { listing: { select: { id: true, listingCode: true, title: true } } } } },
      }),
    ]);

    return ok({
      favorites: favorites.map((f) => toListingApiDto(f.listing)),
      collections,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    if (body?.collectionName) {
      const col = await db.collection.create({
        data: { userId: user.id, name: String(body.collectionName).slice(0, 80) },
      });
      return ok(col, 201);
    }
    const res = await toggleFavorite(user.id, String(body.listingId));
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
