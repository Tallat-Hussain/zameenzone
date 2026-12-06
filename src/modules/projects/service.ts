import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { Money } from "@/lib/money";
import { writeAuditLog } from "@/lib/audit";

export const ReserveUnitSchema = z.object({
  unitId: z.string().min(1),
  holdMinutes: z.number().int().min(5).max(1440).default(60),
  notes: z.string().trim().max(300).optional(),
});

export const CreateProjectSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().trim().min(3).max(140),
  city: z.string().trim().min(2),
  locality: z.string().trim().min(2),
  description: z.string().trim().min(10),
  nocNumber: z.string().trim().optional(),
  nocAuthority: z.string().trim().optional(),
  possessionDate: z.string().trim().optional(),
  minPriceRupees: z.number().positive(),
  maxPriceRupees: z.number().positive(),
  latitude: z.number().default(30.6682),
  longitude: z.number().default(73.1114),
});

export async function listProjects(city?: string) {
  const now = new Date();
  const projects = await db.developerProject.findMany({
    where: {
      status: { in: ["ACTIVE", "COMPLETED"] },
      ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
    },
    include: {
      organization: { select: { id: true, name: true, slug: true, verificationStatus: true } },
      installments: true,
      updates: { orderBy: { publishedAt: "desc" }, take: 3 },
      phases: {
        include: {
          buildings: {
            include: {
              floors: {
                include: {
                  units: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return projects.map((p) => {
    const units = p.phases.flatMap((ph) =>
      ph.buildings.flatMap((b) =>
        b.floors.flatMap((f) =>
          f.units.map((u) => {
            // Query-time reservation expiry enforcement (never rely solely on cron)
            if (u.status === "RESERVED" && u.reservedUntil && u.reservedUntil <= now) {
              return { ...u, status: "AVAILABLE", reservedById: null, reservedUntil: null };
            }
            return u;
          }),
        ),
      ),
    );
    return {
      ...p,
      phases: p.phases.map((ph) => ({
        ...ph,
        buildings: ph.buildings.map((b) => ({
          ...b,
          floors: b.floors.map((f) => ({
            ...f,
            units: f.units.map((u) =>
              u.status === "RESERVED" && u.reservedUntil && u.reservedUntil <= now
                ? { ...u, status: "AVAILABLE", reservedById: null, reservedUntil: null }
                : u,
            ),
          })),
        })),
      })),
      minPriceRupees: Money.fromPaisa(p.minPricePaisa).toWholeRupees(),
      maxPriceRupees: Money.fromPaisa(p.maxPricePaisa).toWholeRupees(),
      unitCounts: {
        total: units.length,
        available: units.filter((u) => u.status === "AVAILABLE").length,
        reserved: units.filter((u) => u.status === "RESERVED").length,
        sold: units.filter((u) => u.status === "SOLD").length,
      },
    };
  });
}

/**
 * Atomic, concurrency-safe unit reservation (FR-DEV-014, BR-017, TC-011).
 * Uses conditional UPDATE WHERE status = 'AVAILABLE' inside a transaction so two concurrent
 * requests cannot both reserve the same unit.
 */
export async function reserveUnitAtomic(
  userId: string,
  input: z.infer<typeof ReserveUnitSchema>,
) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + input.holdMinutes * 60 * 1000);

  const reservation = await db.$transaction(async (tx) => {
    // Acquire PostgreSQL row-level exclusive lock on the target unit
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "ProjectUnit" WHERE id = ${input.unitId} FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new AppError("NOT_FOUND", "Project unit not found", 404);
    }

    // Release any stale expired reservation on this specific unit first
    await tx.unitReservation.updateMany({
      where: { unitId: input.unitId, status: "ACTIVE", expiresAt: { lte: now } },
      data: { status: "EXPIRED" },
    });
    await tx.projectUnit.updateMany({
      where: { id: input.unitId, status: "RESERVED", reservedUntil: { lte: now } },
      data: { status: "AVAILABLE", reservedById: null, reservedUntil: null },
    });

    // Atomic conditional update: only succeeds if status is currently AVAILABLE
    const claimed = await tx.projectUnit.updateMany({
      where: { id: input.unitId, status: "AVAILABLE" },
      data: {
        status: "RESERVED",
        reservedById: userId,
        reservedUntil: expiresAt,
      },
    });

    if (claimed.count === 0) {
      throw new AppError(
        "UNIT_NOT_AVAILABLE",
        "Unit is already reserved, sold, or unavailable",
        409,
      );
    }

    return tx.unitReservation.create({
      data: {
        unitId: input.unitId,
        userId,
        status: "ACTIVE",
        expiresAt,
        notes: input.notes ?? null,
      },
    });
  });

  await writeAuditLog({
    actorId: userId,
    action: "PROJECT_UNIT_RESERVED",
    resourceType: "UnitReservation",
    resourceId: reservation.id,
    payload: { unitId: input.unitId, expiresAt: expiresAt.toISOString() },
  });

  return reservation;
}

export async function createDeveloperProject(
  user: AuthContextUser,
  input: z.infer<typeof CreateProjectSchema>,
) {
  if (!can(user, "project:manage", { organizationId: input.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to manage this developer project", 403);
  }

  const slug = `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;
  return db.developerProject.create({
    data: {
      organizationId: input.organizationId,
      name: input.name,
      slug,
      city: input.city,
      locality: input.locality,
      description: input.description,
      nocNumber: input.nocNumber ?? null,
      nocAuthority: input.nocAuthority ?? null,
      nocStatus: input.nocNumber ? "APPROVED" : "PENDING",
      possessionDate: input.possessionDate ?? null,
      minPricePaisa: Money.fromRupees(input.minPriceRupees).paisa,
      maxPricePaisa: Money.fromRupees(input.maxPriceRupees).paisa,
      latitude: input.latitude,
      longitude: input.longitude,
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
                    create: [
                      {
                        unitCode: "A-101",
                        unitType: "APARTMENT",
                        areaSqFt: 1250,
                        pricePaisa: Money.fromRupees(input.minPriceRupees).paisa,
                        status: "AVAILABLE",
                      },
                      {
                        unitCode: "A-102",
                        unitType: "APARTMENT",
                        areaSqFt: 1650,
                        pricePaisa: Money.fromRupees(input.maxPriceRupees).paisa,
                        status: "AVAILABLE",
                      },
                    ],
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

export const AddProjectUnitSchema = z.object({
  projectId: z.string().min(1),
  unitCode: z.string().trim().min(1).max(40),
  unitType: z.enum(["APARTMENT", "SHOP", "OFFICE", "PENTHOUSE", "PLOT"]).default("APARTMENT"),
  areaSqFt: z.number().positive(),
  priceRupees: z.number().positive(),
  floorId: z.string().optional(),
});

export async function addProjectUnit(
  user: AuthContextUser,
  input: z.infer<typeof AddProjectUnitSchema>,
) {
  const project = await db.developerProject.findUnique({
    where: { id: input.projectId },
    include: { phases: { include: { buildings: { include: { floors: true } } } } },
  });
  if (!project) throw new AppError("NOT_FOUND", "Developer project not found", 404);
  if (!can(user, "project:manage", { organizationId: project.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to manage units in this project", 403);
  }

  let floorId = input.floorId ?? project.phases[0]?.buildings[0]?.floors[0]?.id;
  if (!floorId) {
    const phase = await db.projectPhase.create({
      data: {
        projectId: project.id,
        name: "Phase 1",
        buildings: {
          create: {
            name: "Tower A",
            floors: { create: { floorNumber: 1, label: "1st Floor" } },
          },
        },
      },
      include: { buildings: { include: { floors: true } } },
    });
    floorId = phase.buildings[0]!.floors[0]!.id;
  }

  return db.projectUnit.create({
    data: {
      floorId,
      unitCode: input.unitCode,
      unitType: input.unitType,
      areaSqFt: input.areaSqFt,
      pricePaisa: Money.fromRupees(input.priceRupees).paisa,
      status: "AVAILABLE",
    },
  });
}

export async function releaseUnitReservation(user: AuthContextUser, unitId: string) {
  return db.$transaction(async (tx) => {
    const lockedUnits = await tx.$queryRaw<Array<{ id: string; status: string; reservedById: string | null; floorId: string }>>`
      SELECT "id", "status", "reservedById", "floorId"
      FROM "ProjectUnit"
      WHERE "id" = ${unitId}
      FOR UPDATE
    `;
    const unit = lockedUnits[0];
    if (!unit) throw new AppError("NOT_FOUND", "Project unit not found", 404);

    const floor = await tx.projectFloor.findUnique({
      where: { id: unit.floorId },
      include: { building: { include: { phase: { include: { project: true } } } } },
    });
    const orgId = floor?.building.phase.project.organizationId;
    const isReserver = unit.reservedById === user.id;
    const isDevManager = orgId ? can(user, "project:manage", { organizationId: orgId }) : false;

    if (!isReserver && !isDevManager) {
      throw new AppError("FORBIDDEN", "Not authorized to release this unit reservation", 403);
    }

    await tx.unitReservation.updateMany({
      where: { unitId: unit.id, status: "ACTIVE" },
      data: { status: "RELEASED" },
    });

    const updated = await tx.projectUnit.update({
      where: { id: unit.id },
      data: { status: "AVAILABLE", reservedById: null, reservedUntil: null },
    });

    await writeAuditLog({
      actorId: user.id,
      action: "PROJECT_UNIT_RELEASED",
      resourceType: "ProjectUnit",
      resourceId: unit.id,
    });

    return updated;
  });
}
