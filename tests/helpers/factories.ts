import crypto from "crypto";
import { authenticator } from "otplib";
import { db } from "@/lib/db";
import { AuthContextUser } from "@/lib/authz";
import { Role } from "@/lib/constants";
import { encryptSensitive, generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { Money } from "@/lib/money";

let seqCounter = 1;
function uniqueSuffix(): string {
  return `${Date.now().toString(36)}-${seqCounter++}-${crypto.randomBytes(2).toString("hex")}`;
}

export async function createTestUser(opts: {
  email?: string;
  fullName?: string;
  role?: Role;
  organizationId?: string | null;
  mfaEnabled?: boolean;
  verificationLevel?: number;
  status?: string;
} = {}) {
  const sfx = uniqueSuffix();
  const role: Role = opts.role ?? "CUSTOMER";
  const mfaEnabled = opts.mfaEnabled ?? false;
  const totpSecret = mfaEnabled ? authenticator.generateSecret() : null;

  const user = await db.user.create({
    data: {
      email: opts.email ?? `user-${sfx}@test.zameenzone.local`,
      passwordHash: "test-hash-placeholder",
      fullName: opts.fullName ?? `Test User ${sfx}`,
      emailVerified: true,
      mfaEnabled,
      mfaSecretEncrypted: totpSecret ? encryptSensitive(totpSecret) : null,
      status: opts.status ?? "ACTIVE",
      verificationLevel: opts.verificationLevel ?? 2,
      profile: { create: { city: "Sahiwal" } },
      preferences: { create: { locale: "en", marlaSqFt: 225 } },
      roles: {
        create: {
          role,
          organizationId: opts.organizationId ?? null,
        },
      },
    },
    include: { roles: true },
  });

  const authUser: AuthContextUser = {
    id: user.id,
    email: user.email,
    status: user.status,
    roles: user.roles.map((r) => ({
      role: r.role as Role,
      organizationId: r.organizationId,
    })),
    mfaEnabled: user.mfaEnabled,
    mfaVerified: mfaEnabled,
    verificationLevel: user.verificationLevel,
  };

  return { user, authUser, totpSecret };
}

export async function createTestSession(opts: {
  userId: string;
  surface?: "public" | "admin";
  mfaVerified?: boolean;
}) {
  const token = generateOpaqueToken(32);
  const session = await db.session.create({
    data: {
      userId: opts.userId,
      tokenHash: sha256Hex(token),
      surface: opts.surface ?? "public",
      mfaVerified: opts.mfaVerified ?? true,
      expiresAt: new Date(Date.now() + 3600 * 1000),
    },
  });
  return { session, token };
}

export async function createTestOrganization(opts: {
  type?: "AGENCY" | "DEVELOPER" | "SOCIETY";
  name?: string;
  city?: string;
} = {}) {
  const sfx = uniqueSuffix();
  return db.organization.create({
    data: {
      type: opts.type ?? "AGENCY",
      name: opts.name ?? `Test Org ${sfx}`,
      slug: `test-org-${sfx}`,
      city: opts.city ?? "Sahiwal",
      verificationStatus: "VERIFIED",
    },
  });
}

export async function createTestPropertyAndListing(opts: {
  authorId: string;
  organizationId?: string | null;
  societyId?: string | null;
  listingCode?: string;
  title?: string;
  titleUr?: string;
  description?: string;
  purpose?: string;
  category?: string;
  subType?: string;
  province?: string;
  district?: string;
  city?: string;
  locality?: string;
  phaseName?: string | null;
  blockName?: string | null;
  priceRupees?: number;
  areaValue?: number;
  areaUnit?: string;
  marlaStandardSqFt?: number;
  normalizedAreaSqFt?: number;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  condition?: string;
  amenities?: string[];
  status?: string;
  relationshipToProp?: string;
  expiresAt?: Date | null;
  publishedAt?: Date | null;
  isSponsored?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  verifiedBadge?: boolean;
}) {
  const sfx = uniqueSuffix();
  const areaValue = opts.areaValue ?? 10;
  const marlaStd = opts.marlaStandardSqFt ?? 225;
  const normalizedAreaSqFt = opts.normalizedAreaSqFt ?? areaValue * marlaStd;
  const pricePaisa = Money.fromRupees(opts.priceRupees ?? 25_000_000).paisa;
  const status = opts.status ?? "PUBLISHED";

  const property = await db.property.create({
    data: {
      ownerId: opts.authorId,
      category: opts.category ?? "RESIDENTIAL",
      subType: opts.subType ?? "HOUSE",
      province: opts.province ?? "Punjab",
      district: opts.district ?? opts.city ?? "Sahiwal",
      city: opts.city ?? "Sahiwal",
      locality: opts.locality ?? "Farid Town",
      phaseName: opts.phaseName ?? null,
      blockName: opts.blockName ?? null,
      latitude: opts.latitude !== undefined ? opts.latitude : 30.6682,
      longitude: opts.longitude !== undefined ? opts.longitude : 73.1114,
      areaValue,
      areaUnit: opts.areaUnit ?? "MARLA",
      marlaStandardSqFt: marlaStd,
      normalizedAreaSqFt,
      bedrooms: opts.bedrooms ?? 4,
      bathrooms: opts.bathrooms ?? 4,
      furnished: opts.furnished ?? false,
      condition: opts.condition ?? "GOOD",
      amenitiesJson: JSON.stringify(opts.amenities ?? ["Parking", "Security"]),
    },
  });

  const listing = await db.listing.create({
    data: {
      listingCode: opts.listingCode ?? `ZS-TEST-${sfx}`,
      propertyId: property.id,
      authorId: opts.authorId,
      organizationId: opts.organizationId ?? null,
      societyId: opts.societyId ?? null,
      purpose: opts.purpose ?? "SALE",
      title: opts.title ?? `Test 10 Marla House in ${opts.locality ?? "Farid Town"}`,
      titleUr: opts.titleUr ?? null,
      description: opts.description ?? "Well-built property with all utilities and clean documentation.",
      pricePaisa,
      relationshipToProp: opts.relationshipToProp ?? "OWNER",
      authorityDeclared: true,
      status,
      isSponsored: opts.isSponsored ?? false,
      publishedAt: opts.publishedAt !== undefined ? opts.publishedAt : status === "PUBLISHED" ? new Date() : null,
      expiresAt: opts.expiresAt !== undefined ? opts.expiresAt : new Date(Date.now() + 30 * 24 * 3600 * 1000),
    },
    include: { property: true, media: true, verifications: true },
  });

  if (opts.verifiedBadge) {
    await db.verificationRequest.create({
      data: {
        requesterId: opts.authorId,
        listingId: listing.id,
        targetLevel: "DOCUMENT_REVIEWED",
        status: "APPROVED_BADGE",
      },
    });
  }

  return { property, listing };
}

export async function createTestDeveloperProjectUnit(opts: {
  organizationId: string;
  priceRupees?: number;
  status?: string;
}) {
  const sfx = uniqueSuffix();
  const project = await db.developerProject.create({
    data: {
      organizationId: opts.organizationId,
      name: `Test Project ${sfx}`,
      slug: `test-project-${sfx}`,
      city: "Sahiwal",
      locality: "Canal View",
      description: "Test developer project for automated verification.",
      minPricePaisa: Money.fromRupees(10_000_000).paisa,
      maxPricePaisa: Money.fromRupees(20_000_000).paisa,
      latitude: 30.6682,
      longitude: 73.1114,
      phases: {
        create: {
          name: "Phase 1",
          buildings: {
            create: {
              name: "Tower A",
              floors: {
                create: {
                  floorNumber: 1,
                  label: "1st Floor",
                  units: {
                    create: {
                      unitCode: `U-${sfx}`,
                      unitType: "APARTMENT",
                      areaSqFt: 1200,
                      pricePaisa: Money.fromRupees(opts.priceRupees ?? 15_000_000).paisa,
                      status: opts.status ?? "AVAILABLE",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    include: {
      phases: {
        include: {
          buildings: {
            include: {
              floors: {
                include: { units: true },
              },
            },
          },
        },
      },
    },
  });

  const unit = project.phases[0]!.buildings[0]!.floors[0]!.units[0]!;
  return { project, unit };
}
