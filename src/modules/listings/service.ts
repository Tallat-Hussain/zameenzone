import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { Money } from "@/lib/money";
import { toSquareFeet } from "@/lib/units";
import { assertValidListingTransition } from "@/lib/state-machines/listing";
import { writeAuditLog } from "@/lib/audit";
import { AreaUnit, ListingState } from "@/lib/constants";
import { generatePropertySvgDataUri } from "@/lib/synthetic-assets";
import { CreateListingSchema, ModerateListingSchema, UpdateListingSchema } from "./validators";

async function nextListingCode(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(77665511)`;
  const year = new Date().getFullYear();
  const prefix = `ZS-${year}-`;
  const latest = await tx.listing.findFirst({
    where: { listingCode: { startsWith: prefix } },
    orderBy: { listingCode: "desc" },
    select: { listingCode: true },
  });
  let nextNum = 1;
  if (latest?.listingCode) {
    const tail = Number(latest.listingCode.slice(prefix.length));
    if (Number.isFinite(tail) && tail >= 1) nextNum = Math.floor(tail) + 1;
  }
  // Guarantee uniqueness even if legacy codes exist
  while (true) {
    const candidate = `${prefix}${String(nextNum).padStart(6, "0")}`;
    const clash = await tx.listing.findUnique({ where: { listingCode: candidate }, select: { id: true } });
    if (!clash) return candidate;
    nextNum += 1;
  }
}

export async function createListingDraft(
  user: AuthContextUser,
  input: z.infer<typeof CreateListingSchema>,
) {
  if (!can(user, "listing:create")) {
    throw new AppError("FORBIDDEN", "Not allowed to create listings", 403);
  }

  // Enforce org membership if organizationId supplied (BR-012, BR-021)
  if (input.organizationId) {
    const inOrg = user.roles.some((r) => r.organizationId === input.organizationId);
    if (!inOrg) {
      throw new AppError("FORBIDDEN", "Cannot create listing under another organization", 403);
    }
  }

  const normalizedSqFt = toSquareFeet(input.areaValue, input.areaUnit, input.marlaStandardSqFt);
  const pricePaisa = Money.fromRupees(input.priceRupees).paisa;

  // Duplicate detection heuristic (FR-LST-016): same city, locality, subType, similar area & price
  const candidates = await db.listing.findMany({
    where: {
      status: { in: ["PUBLISHED", "SUBMITTED", "UNDER_REVIEW"] },
      purpose: input.purpose,
      property: {
        city: input.city,
        locality: input.locality,
        subType: input.subType,
        normalizedAreaSqFt: { gte: normalizedSqFt * 0.95, lte: normalizedSqFt * 1.05 },
      },
    },
    select: { id: true, pricePaisa: true },
    take: 5,
  });

  let duplicateScore = 0;
  let duplicateOfId: string | null = null;
  for (const c of candidates) {
    const ratio = Number(c.pricePaisa) / Math.max(1, Number(pricePaisa));
    if (ratio >= 0.9 && ratio <= 1.1) {
      duplicateScore = 0.9;
      duplicateOfId = c.id;
      break;
    }
  }

  const initialStatus: ListingState = input.submitImmediately ? "SUBMITTED" : "DRAFT";

  const created = await db.$transaction(async (tx) => {
    const listingCode = await nextListingCode(tx);
    const property = await tx.property.create({
      data: {
        ownerId: user.id,
        category: input.category,
        subType: input.subType,
        province: input.province,
        district: input.district,
        city: input.city,
        locality: input.locality,
        phaseName: input.phaseName ?? null,
        blockName: input.blockName ?? null,
        streetAddress: input.streetAddress ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        areaValue: input.areaValue,
        areaUnit: input.areaUnit,
        marlaStandardSqFt: input.marlaStandardSqFt,
        normalizedAreaSqFt: normalizedSqFt,
        coveredAreaSqFt: input.coveredAreaSqFt ?? null,
        frontageFt: input.frontageFt ?? null,
        bedrooms: input.bedrooms,
        bathrooms: input.bathrooms,
        furnished: input.furnished,
        kitchens: input.kitchens,
        floors: input.floors,
        constructionYear: input.constructionYear ?? null,
        condition: input.condition,
        ownershipType: input.ownershipType,
        possessionStatus: input.possessionStatus,
        amenitiesJson: JSON.stringify(input.amenities),
        utilitiesJson: JSON.stringify(input.utilities),
      },
    });

    const listing = await tx.listing.create({
      data: {
        listingCode,
        propertyId: property.id,
        authorId: user.id,
        organizationId: input.organizationId ?? null,
        societyId: input.societyId ?? null,
        plotId: input.plotId ?? null,
        purpose: input.purpose,
        title: input.title,
        titleUr: input.titleUr ?? null,
        description: input.description,
        descriptionUr: input.descriptionUr ?? null,
        pricePaisa,
        negotiable: input.negotiable,
        rentFrequency: input.rentFrequency ?? null,
        relationshipToProp: input.relationshipToProp,
        authorityDeclared: input.authorityDeclared,
        status: initialStatus,
        duplicateScore,
        duplicateOfId,
        scheduledPublishAt: input.scheduledPublishAt ? new Date(input.scheduledPublishAt) : null,
        media: {
          create: {
            type: "PHOTO",
            url: generatePropertySvgDataUri({
              title: input.title,
              subType: input.subType,
              city: input.city,
            }),
            storageKey: `synthetic/${listingCode}.svg`,
            mimeType: "image/svg+xml",
            sizeBytes: 1024,
            sortOrder: 0,
            caption: `${input.subType} in ${input.locality}, ${input.city}`,
          },
        },
        versions: {
          create: {
            versionNum: 1,
            changedById: user.id,
            changeNote: "Initial creation",
            snapshotJson: JSON.stringify({
              title: input.title,
              description: input.description,
              priceRupees: input.priceRupees,
              areaValue: input.areaValue,
              areaUnit: input.areaUnit,
            }),
          },
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: initialStatus,
            actorId: user.id,
            reason: input.submitImmediately ? "Created and submitted for review" : "Saved as draft",
          },
        },
        priceHistory: {
          create: {
            pricePaisa,
            changedBy: user.id,
          },
        },
      },
      include: { property: true, media: true, verifications: true },
    });

    return listing;
  });

  await writeAuditLog({
    actorId: user.id,
    action: "LISTING_CREATED",
    resourceType: "Listing",
    resourceId: created.id,
    payload: { listingCode: created.listingCode, status: created.status, duplicateScore },
  });

  return toListingApiDto(created);
}

export async function submitListingForReview(user: AuthContextUser, listingId: string) {
  const listing = await db.listing.findUnique({
    where: { id: listingId },
    include: { property: true, media: true, verifications: true },
  });
  if (!listing || listing.deletedAt) throw new AppError("NOT_FOUND", "Listing not found", 404);

  if (!can(user, "listing:submit", { authorId: listing.authorId, organizationId: listing.organizationId })) {
    throw new AppError("FORBIDDEN", "Not allowed to submit this listing", 403);
  }

  const hasMandatoryFields =
    Boolean(listing.title.trim()) &&
    Boolean(listing.description.trim()) &&
    listing.pricePaisa > 0n &&
    listing.property.normalizedAreaSqFt > 0 &&
    listing.authorityDeclared;

  assertValidListingTransition(listing.status as ListingState, "SUBMITTED", {
    actorId: user.id,
    authorId: listing.authorId,
    hasMandatoryFields,
  });

  const updated = await db.$transaction(async (tx) => {
    const l = await tx.listing.update({
      where: { id: listing.id },
      data: { status: "SUBMITTED", rejectionReason: null },
      include: { property: true, media: true, verifications: true },
    });
    await tx.listingStatusHistory.create({
      data: {
        listingId: listing.id,
        fromStatus: listing.status,
        toStatus: "SUBMITTED",
        actorId: user.id,
        reason: "Submitted for moderation",
      },
    });
    return l;
  });

  await writeAuditLog({
    actorId: user.id,
    action: "LISTING_SUBMITTED",
    resourceType: "Listing",
    resourceId: listing.id,
  });

  return toListingApiDto(updated);
}

export async function moderateListing(
  user: AuthContextUser,
  listingId: string,
  input: z.infer<typeof ModerateListingSchema>,
) {
  const listing = await db.listing.findUnique({
    where: { id: listingId },
    include: { property: true, media: true, verifications: true },
  });
  if (!listing || listing.deletedAt) throw new AppError("NOT_FOUND", "Listing not found", 404);

  if (!can(user, "listing:moderate", { authorId: listing.authorId, organizationId: listing.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to moderate this listing (self-approval forbidden)", 403);
  }

  if (input.decision === "SUSPEND") {
    assertValidListingTransition(listing.status as ListingState, "SUSPENDED", {
      actorId: user.id,
      authorId: listing.authorId,
    });
    const suspended = await db.$transaction(async (tx) => {
      const l = await tx.listing.update({
        where: { id: listing.id },
        data: { status: "SUSPENDED", rejectionReason: input.reason ?? "Suspended by moderator" },
        include: { property: true, media: true, verifications: true },
      });
      await tx.listingStatusHistory.create({
        data: {
          listingId: listing.id,
          fromStatus: listing.status,
          toStatus: "SUSPENDED",
          actorId: user.id,
          reason: input.reason ?? "Suspended by moderator",
        },
      });
      return l;
    });
    await writeAuditLog({
      actorId: user.id,
      action: "LISTING_SUSPENDED",
      resourceType: "Listing",
      resourceId: listing.id,
      payload: { reason: input.reason },
    });
    return toListingApiDto(suspended);
  }

  // Ensure SUBMITTED passes explicitly through UNDER_REVIEW per Appendix A Figure 2
  let currentStatus = listing.status as ListingState;
  if (currentStatus === "SUBMITTED") {
    assertValidListingTransition("SUBMITTED", "UNDER_REVIEW", {
      actorId: user.id,
      authorId: listing.authorId,
    });
    await db.$transaction([
      db.listing.update({ where: { id: listing.id }, data: { status: "UNDER_REVIEW" } }),
      db.listingStatusHistory.create({
        data: {
          listingId: listing.id,
          fromStatus: "SUBMITTED",
          toStatus: "UNDER_REVIEW",
          actorId: user.id,
          reason: "Moderator opened review",
        },
      }),
    ]);
    currentStatus = "UNDER_REVIEW";
  }

  const targetStatus: ListingState = input.decision === "APPROVE" ? "PUBLISHED" : "REJECTED";
  assertValidListingTransition(currentStatus, targetStatus, {
    actorId: user.id,
    authorId: listing.authorId,
  });

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  const reconfirmationDueAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const updated = await db.$transaction(async (tx) => {
    const l = await tx.listing.update({
      where: { id: listing.id },
      data: {
        status: targetStatus,
        reviewedById: user.id,
        rejectionReason: targetStatus === "REJECTED" ? (input.reason ?? "Needs corrections") : null,
        ...(targetStatus === "PUBLISHED"
          ? { publishedAt: now, expiresAt, reconfirmationDueAt, lastReconfirmedAt: now }
          : {}),
      },
      include: { property: true, media: true, verifications: true },
    });

    await tx.listingStatusHistory.create({
      data: {
        listingId: listing.id,
        fromStatus: currentStatus,
        toStatus: targetStatus,
        actorId: user.id,
        reason: input.reason ?? (targetStatus === "PUBLISHED" ? "Approved by moderator" : "Rejected"),
      },
    });

    await tx.notification.create({
      data: {
        userId: listing.authorId,
        type: "EXPIRY",
        title:
          targetStatus === "PUBLISHED"
            ? `Listing ${listing.listingCode} published`
            : `Listing ${listing.listingCode} rejected`,
        body:
          targetStatus === "PUBLISHED"
            ? `Your listing "${listing.title}" is now live in active search.`
            : `Reason: ${input.reason ?? "Please review mandatory details and resubmit."}`,
        linkUrl: `/listings/${listing.id}`,
      },
    });

    return l;
  });

  await writeAuditLog({
    actorId: user.id,
    action: `LISTING_${targetStatus}`,
    resourceType: "Listing",
    resourceId: listing.id,
    payload: { reason: input.reason },
  });

  return toListingApiDto(updated);
}

export async function updateListingDetails(
  user: AuthContextUser,
  listingId: string,
  input: z.infer<typeof UpdateListingSchema>,
) {
  const listing = await db.listing.findUnique({
    where: { id: listingId },
    include: { property: true, media: true, verifications: true },
  });
  if (!listing || listing.deletedAt) throw new AppError("NOT_FOUND", "Listing not found", 404);

  if (!can(user, "listing:update", { authorId: listing.authorId, organizationId: listing.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to edit this listing", 403);
  }

  // If REJECTED, return to DRAFT before editing
  let workingStatus = listing.status as ListingState;
  if (workingStatus === "REJECTED") {
    assertValidListingTransition("REJECTED", "DRAFT", { actorId: user.id, authorId: listing.authorId });
    workingStatus = "DRAFT";
  }

  const isMaterialChange =
    input.title !== undefined ||
    input.description !== undefined ||
    input.priceRupees !== undefined ||
    input.purpose !== undefined ||
    input.areaValue !== undefined ||
    input.city !== undefined ||
    input.locality !== undefined;

  // BR-024: Material edits to a PUBLISHED listing send it back for review
  const nextStatus: ListingState =
    workingStatus === "PUBLISHED" && isMaterialChange ? "SUBMITTED" : workingStatus;

  const newPricePaisa =
    input.priceRupees !== undefined ? Money.fromRupees(input.priceRupees).paisa : listing.pricePaisa;
  const priceChanged = newPricePaisa !== listing.pricePaisa;
  const priceDropped = newPricePaisa < listing.pricePaisa;

  const updated = await db.$transaction(async (tx) => {
    if (
      input.areaValue !== undefined ||
      input.areaUnit !== undefined ||
      input.bedrooms !== undefined ||
      input.bathrooms !== undefined ||
      input.furnished !== undefined ||
      input.city !== undefined ||
      input.locality !== undefined ||
      input.phaseName !== undefined ||
      input.blockName !== undefined ||
      input.amenities !== undefined
    ) {
      const areaVal = input.areaValue ?? listing.property.areaValue;
      const areaUnit = (input.areaUnit ?? listing.property.areaUnit) as AreaUnit;
      const marlaSqFt = input.marlaStandardSqFt ?? listing.property.marlaStandardSqFt;
      await tx.property.update({
        where: { id: listing.propertyId },
        data: {
          areaValue: areaVal,
          areaUnit,
          marlaStandardSqFt: marlaSqFt,
          normalizedAreaSqFt: toSquareFeet(areaVal, areaUnit, marlaSqFt),
          ...(input.bedrooms !== undefined ? { bedrooms: input.bedrooms } : {}),
          ...(input.bathrooms !== undefined ? { bathrooms: input.bathrooms } : {}),
          ...(input.furnished !== undefined ? { furnished: input.furnished } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.locality !== undefined ? { locality: input.locality } : {}),
          ...(input.phaseName !== undefined ? { phaseName: input.phaseName } : {}),
          ...(input.blockName !== undefined ? { blockName: input.blockName } : {}),
          ...(input.amenities !== undefined ? { amenitiesJson: JSON.stringify(input.amenities) } : {}),
        },
      });
    }

    const latestVersion = await tx.listingVersion.findFirst({
      where: { listingId: listing.id },
      orderBy: { versionNum: "desc" },
    });

    await tx.listingVersion.create({
      data: {
        listingId: listing.id,
        versionNum: (latestVersion?.versionNum ?? 0) + 1,
        changedById: user.id,
        changeNote: input.changeNote ?? (nextStatus === "SUBMITTED" ? "Material edit — re-review required" : "Updated"),
        snapshotJson: JSON.stringify({
          title: input.title ?? listing.title,
          pricePaisa: newPricePaisa.toString(),
          status: nextStatus,
        }),
      },
    });

    if (priceChanged) {
      await tx.listingPriceHistory.create({
        data: {
          listingId: listing.id,
          pricePaisa: newPricePaisa,
          changedBy: user.id,
        },
      });
    }

    if (nextStatus !== listing.status) {
      await tx.listingStatusHistory.create({
        data: {
          listingId: listing.id,
          fromStatus: listing.status,
          toStatus: nextStatus,
          actorId: user.id,
          reason:
            nextStatus === "SUBMITTED"
              ? "Material edit on published listing routed back for moderation"
              : "Returned to draft",
        },
      });
    }

    const l = await tx.listing.update({
      where: { id: listing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.titleUr !== undefined ? { titleUr: input.titleUr } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.descriptionUr !== undefined ? { descriptionUr: input.descriptionUr } : {}),
        ...(input.negotiable !== undefined ? { negotiable: input.negotiable } : {}),
        ...(input.purpose !== undefined ? { purpose: input.purpose } : {}),
        ...(input.societyId !== undefined ? { societyId: input.societyId } : {}),
        pricePaisa: newPricePaisa,
        status: nextStatus,
        ...(nextStatus === "SUBMITTED" ? { reviewedById: null } : {}),
      },
      include: { property: true, media: true, verifications: true },
    });

    if (priceDropped) {
      const favUsers = await tx.favorite.findMany({
        where: { listingId: listing.id },
        select: { userId: true },
      });
      for (const fav of favUsers) {
        await tx.notification.create({
          data: {
            userId: fav.userId,
            type: "PRICE_DROP",
            title: `Price drop on ${listing.listingCode}`,
            body: `"${l.title}" is now ${Money.fromPaisa(newPricePaisa).formatPakistani("en")}.`,
            linkUrl: `/listings/${listing.id}`,
          },
        });
      }
    }

    return l;
  });

  await writeAuditLog({
    actorId: user.id,
    action: "LISTING_UPDATED",
    resourceType: "Listing",
    resourceId: listing.id,
    payload: { nextStatus, priceChanged },
  });

  return toListingApiDto(updated);
}

export async function transitionListingAction(
  user: AuthContextUser,
  listingId: string,
  target: "SOLD_RENTED" | "WITHDRAWN" | "ARCHIVED" | "RENEW",
) {
  const listing = await db.listing.findUnique({
    where: { id: listingId },
    include: { property: true, media: true, verifications: true },
  });
  if (!listing || listing.deletedAt) throw new AppError("NOT_FOUND", "Listing not found", 404);

  if (!can(user, "listing:archive", { authorId: listing.authorId, organizationId: listing.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to change listing lifecycle state", 403);
  }

  const nextStatus: ListingState = target === "RENEW" ? "SUBMITTED" : target;
  assertValidListingTransition(listing.status as ListingState, nextStatus, {
    actorId: user.id,
    authorId: listing.authorId,
    isRenewal: target === "RENEW",
  });

  const updated = await db.$transaction(async (tx) => {
    const l = await tx.listing.update({
      where: { id: listing.id },
      data: {
        status: nextStatus,
        ...(target === "RENEW" ? { reviewedById: null } : {}),
      },
      include: { property: true, media: true, verifications: true },
    });
    await tx.listingStatusHistory.create({
      data: {
        listingId: listing.id,
        fromStatus: listing.status,
        toStatus: nextStatus,
        actorId: user.id,
        reason: target === "RENEW" ? "Renewed expired listing for moderation review" : `Marked ${target}`,
      },
    });
    return l;
  });

  await writeAuditLog({
    actorId: user.id,
    action: `LISTING_${target}`,
    resourceType: "Listing",
    resourceId: listing.id,
  });

  return toListingApiDto(updated);
}

export function toListingApiDto(listing: {
  id: string;
  listingCode: string;
  title: string;
  titleUr?: string | null;
  description: string;
  descriptionUr?: string | null;
  purpose: string;
  pricePaisa: bigint;
  currency: string;
  negotiable: boolean;
  status: string;
  isSponsored: boolean;
  sponsoredTier?: string | null;
  relationshipToProp: string;
  viewsCount: number;
  enquiriesCount: number;
  publishedAt?: Date | null;
  expiresAt?: Date | null;
  authorId: string;
  organizationId?: string | null;
  property: {
    id: string;
    category: string;
    subType: string;
    province: string;
    district: string;
    city: string;
    locality: string;
    latitude: number | null;
    longitude: number | null;
    areaValue: number;
    areaUnit: string;
    marlaStandardSqFt: number;
    normalizedAreaSqFt: number;
    bedrooms: number;
    bathrooms: number;
    condition: string;
    ownershipType: string;
    possessionStatus: string;
    amenitiesJson: string;
  };
  media?: Array<{ id: string; url: string; type: string; caption: string | null }>;
  verifications?: Array<{ targetLevel: string; status: string }>;
}) {
  const approvedLevels = new Set(
    (listing.verifications ?? [])
      .filter((v) => v.status === "APPROVED_BADGE")
      .map((v) => v.targetLevel),
  );

  return {
    id: listing.id,
    listingId: listing.listingCode,
    title: listing.title,
    titleUr: listing.titleUr ?? null,
    description: listing.description,
    descriptionUr: listing.descriptionUr ?? null,
    category: listing.property.category,
    propertyType: listing.property.subType,
    purpose: listing.purpose,
    location: {
      country: "Pakistan",
      province: listing.property.province,
      district: listing.property.district,
      city: listing.property.city,
      locality: listing.property.locality,
      latitude: listing.property.latitude,
      longitude: listing.property.longitude,
    },
    price: Money.fromPaisa(listing.pricePaisa, listing.currency).toApiJson(),
    priceFormatted: Money.fromPaisa(listing.pricePaisa, listing.currency).formatPakistani("en"),
    priceFormattedUr: Money.fromPaisa(listing.pricePaisa, listing.currency).formatPakistani("ur"),
    negotiable: listing.negotiable,
    area: {
      value: listing.property.areaValue,
      unit: listing.property.areaUnit,
      squareFeet: Math.round(listing.property.normalizedAreaSqFt * 100) / 100,
      squareFeetPerMarla: listing.property.marlaStandardSqFt,
    },
    bedrooms: listing.property.bedrooms,
    bathrooms: listing.property.bathrooms,
    condition: listing.property.condition,
    ownershipType: listing.property.ownershipType,
    possessionStatus: listing.property.possessionStatus,
    amenities: JSON.parse(listing.property.amenitiesJson || "[]") as string[],
    status: listing.status,
    isSponsored: listing.isSponsored,
    sponsoredTier: listing.sponsoredTier ?? null,
    relationshipToProp: listing.relationshipToProp,
    viewsCount: listing.viewsCount,
    enquiriesCount: listing.enquiriesCount,
    publishedAt: listing.publishedAt?.toISOString() ?? null,
    expiresAt: listing.expiresAt?.toISOString() ?? null,
    authorId: listing.authorId,
    organizationId: listing.organizationId ?? null,
    media: listing.media ?? [],
    verification: {
      identityVerified: approvedLevels.has("IDENTITY_VERIFIED") || approvedLevels.has("DOCUMENT_REVIEWED"),
      documentsReviewed: approvedLevels.has("DOCUMENT_REVIEWED"),
      locationVerified: approvedLevels.has("LOCATION_VERIFIED"),
      physicallyInspected: approvedLevels.has("PHYSICALLY_INSPECTED"),
      authorityConfirmed: approvedLevels.has("AUTHORITY_CONFIRMED"),
    },
  };
}
