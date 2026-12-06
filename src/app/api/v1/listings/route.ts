import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getCurrentSessionUser, requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { CreateListingSchema } from "@/modules/listings/validators";
import { createListingDraft, toListingApiDto } from "@/modules/listings/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const scope = request.nextUrl.searchParams.get("scope") ?? "public";
    const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") ?? 1));
    const pageSize = Math.min(50, Math.max(1, Number(request.nextUrl.searchParams.get("pageSize") ?? 20)));

    if (scope === "mine") {
      const { user } = await requireAuth();
      const [total, items] = await Promise.all([
        db.listing.count({ where: { authorId: user.id, deletedAt: null } }),
        db.listing.findMany({
          where: { authorId: user.id, deletedAt: null },
          include: { property: true, media: { take: 1 }, verifications: true },
          orderBy: { updatedAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      return ok({ items: items.map(toListingApiDto), total, page, pageSize });
    }

    if (scope === "moderation") {
      const { user } = await requireAuth();
      const isMod = user.roles.some((r) => ["VERIFIER", "ADMIN", "COMPLIANCE"].includes(r.role));
      if (!isMod) {
        return ok({ items: [], total: 0, page, pageSize });
      }
      const [total, items] = await Promise.all([
        db.listing.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, deletedAt: null } }),
        db.listing.findMany({
          where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, deletedAt: null },
          include: { property: true, media: { take: 1 }, verifications: true },
          orderBy: { updatedAt: "asc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      return ok({ items: items.map(toListingApiDto), total, page, pageSize });
    }

    const session = await getCurrentSessionUser();
    const orgId = request.nextUrl.searchParams.get("organizationId");
    if (scope === "org" && session && orgId) {
      const inOrg = session.user.roles.some((r) => r.organizationId === orgId);
      if (!inOrg) return ok({ items: [], total: 0, page, pageSize });
      const [total, items] = await Promise.all([
        db.listing.count({ where: { organizationId: orgId, deletedAt: null } }),
        db.listing.findMany({
          where: { organizationId: orgId, deletedAt: null },
          include: { property: true, media: { take: 1 }, verifications: true },
          orderBy: { updatedAt: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      return ok({ items: items.map(toListingApiDto), total, page, pageSize });
    }

    const now = new Date();
    const [total, items] = await Promise.all([
      db.listing.count({
        where: { status: "PUBLISHED", deletedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      }),
      db.listing.findMany({
        where: { status: "PUBLISHED", deletedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        include: { property: true, media: { take: 2 }, verifications: { where: { status: "APPROVED_BADGE" } } },
        orderBy: [{ isSponsored: "desc" }, { publishedAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return ok({ items: items.map(toListingApiDto), total, page, pageSize });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = CreateListingSchema.parse(body);
    const created = await createListingDraft(user, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
