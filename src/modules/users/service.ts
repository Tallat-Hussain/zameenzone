import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { AREA_UNITS, MARLA_STANDARDS } from "@/lib/constants";

export const UpdateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(25).optional(),
  bio: z.string().trim().max(500).optional(),
  city: z.string().trim().max(80).optional(),
  addressLine: z.string().trim().max(200).optional(),
  whatsappNumber: z.string().trim().max(20).optional(),
  showPhonePublic: z.boolean().optional(),
  showEmailPublic: z.boolean().optional(),
  locale: z.enum(["en", "ur"]).optional(),
  areaUnit: z.enum(AREA_UNITS).optional(),
  marlaSqFt: z.number().refine((v) => (MARLA_STANDARDS as readonly number[]).includes(v), "Invalid marla standard").optional(),
  preferredCities: z.array(z.string()).optional(),
  marketingOptIn: z.boolean().optional(),
  smsAlertsOptIn: z.boolean().optional(),
  emailAlertsOptIn: z.boolean().optional(),
  whatsappOptIn: z.boolean().optional(),
});

export async function getMyProfile(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      preferences: true,
      roles: { where: { isActive: true }, include: { organization: true } },
      blockedUsers: { include: { blocked: { select: { id: true, fullName: true, email: true } } } },
    },
  });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);

  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    mfaEnabled: user.mfaEnabled,
    verificationLevel: user.verificationLevel,
    cnicMasked: user.cnicMasked,
    passportMasked: user.passportMasked,
    status: user.status,
    profile: user.profile,
    preferences: user.preferences,
    roles: user.roles.map((r) => ({
      role: r.role,
      organizationId: r.organizationId,
      organizationName: r.organization?.name ?? null,
    })),
    blockedUsers: user.blockedUsers.map((b) => ({
      id: b.blocked.id,
      fullName: b.blocked.fullName,
    })),
  };
}

export async function updateMyProfile(userId: string, input: z.infer<typeof UpdateProfileSchema>) {
  await db.$transaction(async (tx) => {
    if (input.fullName !== undefined || input.phone !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        },
      });
    }

    await tx.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        bio: input.bio ?? null,
        city: input.city ?? null,
        addressLine: input.addressLine ?? null,
        whatsappNumber: input.whatsappNumber ?? null,
        showPhonePublic: input.showPhonePublic ?? false,
        showEmailPublic: input.showEmailPublic ?? false,
      },
      update: {
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.addressLine !== undefined ? { addressLine: input.addressLine } : {}),
        ...(input.whatsappNumber !== undefined ? { whatsappNumber: input.whatsappNumber } : {}),
        ...(input.showPhonePublic !== undefined ? { showPhonePublic: input.showPhonePublic } : {}),
        ...(input.showEmailPublic !== undefined ? { showEmailPublic: input.showEmailPublic } : {}),
      },
    });

    await tx.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        locale: input.locale ?? "en",
        areaUnit: input.areaUnit ?? "MARLA",
        marlaSqFt: input.marlaSqFt ?? 225,
        preferredCities: JSON.stringify(input.preferredCities ?? []),
        marketingOptIn: input.marketingOptIn ?? false,
        smsAlertsOptIn: input.smsAlertsOptIn ?? true,
        emailAlertsOptIn: input.emailAlertsOptIn ?? true,
        whatsappOptIn: input.whatsappOptIn ?? false,
      },
      update: {
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        ...(input.areaUnit !== undefined ? { areaUnit: input.areaUnit } : {}),
        ...(input.marlaSqFt !== undefined ? { marlaSqFt: input.marlaSqFt } : {}),
        ...(input.preferredCities !== undefined ? { preferredCities: JSON.stringify(input.preferredCities) } : {}),
        ...(input.marketingOptIn !== undefined ? { marketingOptIn: input.marketingOptIn } : {}),
        ...(input.smsAlertsOptIn !== undefined ? { smsAlertsOptIn: input.smsAlertsOptIn } : {}),
        ...(input.emailAlertsOptIn !== undefined ? { emailAlertsOptIn: input.emailAlertsOptIn } : {}),
        ...(input.whatsappOptIn !== undefined ? { whatsappOptIn: input.whatsappOptIn } : {}),
      },
    });

    if (input.marketingOptIn !== undefined) {
      await tx.consentRecord.create({
        data: {
          userId,
          consentType: "MARKETING",
          granted: input.marketingOptIn,
          version: "1.0-draft",
        },
      });
    }
  });

  await writeAuditLog({
    actorId: userId,
    action: "USER_PROFILE_UPDATED",
    resourceType: "User",
    resourceId: userId,
  });

  return getMyProfile(userId);
}

/**
 * Generates personal data export JSON (FR-USR-008, PRV-005).
 */
export async function exportPersonalData(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      preferences: true,
      consents: true,
      authoredListings: { select: { id: true, listingCode: true, title: true, status: true, createdAt: true } },
      enquiriesSent: true,
      favorites: true,
      savedSearches: true,
    },
  });
  if (!user) throw new AppError("NOT_FOUND", "User not found", 404);

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      cnicMasked: user.cnicMasked,
      createdAt: user.createdAt,
    },
    profile: user.profile,
    preferences: user.preferences,
    consents: user.consents,
    listings: user.authoredListings,
    enquiriesCount: user.enquiriesSent.length,
    favoritesCount: user.favorites.length,
    savedSearches: user.savedSearches,
  };

  const record = await db.dataExportRequest.create({
    data: {
      userId,
      status: "READY",
      payloadJson: JSON.stringify(exportPayload),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  await writeAuditLog({
    actorId: userId,
    action: "PERSONAL_DATA_EXPORTED",
    resourceType: "DataExportRequest",
    resourceId: record.id,
  });

  return { exportId: record.id, payload: exportPayload };
}

/**
 * Processes account deletion request while honoring active LegalHold records (PRV-007, PRV-015, TC-020).
 */
export async function requestAccountDeletion(userId: string, reason?: string) {
  const activeHold = await db.legalHold.findFirst({
    where: { targetType: "USER", targetId: userId, active: true },
  });

  if (activeHold) {
    const req = await db.deletionRequest.create({
      data: {
        userId,
        status: "BLOCKED_LEGAL_HOLD",
        reason: reason ?? "User requested account deletion",
        holdNotes: `Retained under active legal hold: ${activeHold.reason}`,
        processedAt: new Date(),
      },
    });
    await writeAuditLog({
      actorId: userId,
      action: "DELETION_BLOCKED_LEGAL_HOLD",
      resourceType: "DeletionRequest",
      resourceId: req.id,
      payload: { legalHoldId: activeHold.id },
    });
    return {
      status: "BLOCKED_LEGAL_HOLD" as const,
      message: "Your records are subject to an active legal hold and cannot be deleted until released.",
      requestId: req.id,
    };
  }

  const anonymizedEmail = `deleted-${userId}@redacted.zameenzone.local`;
  const req = await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        status: "DELETED",
        deletedAt: new Date(),
        email: anonymizedEmail,
        phone: null,
        fullName: "Deleted User",
        cnicEncrypted: null,
        passportEncrypted: null,
      },
    });
    await tx.session.updateMany({
      where: { userId },
      data: { revokedAt: new Date() },
    });
    return tx.deletionRequest.create({
      data: {
        userId,
        status: "COMPLETED",
        reason: reason ?? "User requested account deletion",
        processedAt: new Date(),
      },
    });
  });

  await writeAuditLog({
    actorId: userId,
    action: "ACCOUNT_DELETED_ANONYMIZED",
    resourceType: "DeletionRequest",
    resourceId: req.id,
  });

  return { status: "COMPLETED" as const, requestId: req.id };
}
