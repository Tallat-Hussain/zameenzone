import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { getCurrentSessionUser, requireAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { db } from "@/lib/db";
import { UpdateListingSchema } from "@/modules/listings/validators";
import { toListingApiDto, updateListingDetails } from "@/modules/listings/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const listing = await db.listing.findFirst({
      where: { OR: [{ id }, { listingCode: id }], deletedAt: null },
      include: {
        property: true,
        media: { orderBy: { sortOrder: "asc" } },
        verifications: { where: { status: "APPROVED_BADGE" } },
        priceHistory: { orderBy: { createdAt: "desc" }, take: 10 },
        versions: { orderBy: { versionNum: "desc" }, take: 10 },
        organization: { select: { id: true, name: true, slug: true, verificationStatus: true } },
        author: { select: { id: true, fullName: true, verificationLevel: true } },
      },
    });
    if (!listing) throw new AppError("NOT_FOUND", "Listing not found", 404);

    const session = await getCurrentSessionUser();
    const isPublic = listing.status === "PUBLISHED" && (!listing.expiresAt || listing.expiresAt > new Date());

    if (
      !can(session?.user, "listing:read", {
        isPublic,
        authorId: listing.authorId,
        organizationId: listing.organizationId,
      })
    ) {
      throw new AppError("FORBIDDEN", "You cannot access this listing", 403);
    }

    if (isPublic) {
      await db.listing.update({ where: { id: listing.id }, data: { viewsCount: { increment: 1 } } });
    }

    return ok({
      ...toListingApiDto(listing),
      author: listing.author,
      organization: listing.organization,
      priceHistory: listing.priceHistory.map((p) => ({
        priceRupees: Math.round(Number(p.pricePaisa) / 100),
        createdAt: p.createdAt.toISOString(),
      })),
      versionsCount: listing.versions.length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const input = UpdateListingSchema.parse(body);
    const updated = await updateListingDetails(user, id, input);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
