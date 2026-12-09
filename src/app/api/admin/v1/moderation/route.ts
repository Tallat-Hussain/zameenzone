import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { AppError } from "@/lib/api-response";
import { db } from "@/lib/db";
import { moderateListing, toListingApiDto } from "@/modules/listings/service";
import { ModerateListingSchema } from "@/modules/listings/validators";

const AdminModerateBodySchema = ModerateListingSchema.extend({
  listingId: z.string().min(1),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAdminAuth();
    const allowed = user.roles.some((r) => ["VERIFIER", "COMPLIANCE", "ADMIN"].includes(r.role));
    if (!allowed) {
      throw new AppError("FORBIDDEN", "Moderator role required", 403);
    }
    const items = await db.listing.findMany({
      where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, deletedAt: null },
      include: { property: true, media: { take: 1 }, verifications: true },
      orderBy: { updatedAt: "asc" },
      take: 60,
    });
    return ok(items.map(toListingApiDto));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminAuth();
    const body = await request.json();
    const input = AdminModerateBodySchema.parse(body);
    const result = await moderateListing(user, input.listingId, {
      decision: input.decision,
      reason: input.reason,
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
