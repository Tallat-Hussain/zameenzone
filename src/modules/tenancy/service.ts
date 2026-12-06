import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { Money } from "@/lib/money";

export const CreateTenancySchema = z.object({
  propertyId: z.string().min(1),
  tenantName: z.string().trim().min(2),
  tenantPhone: z.string().trim().min(7),
  monthlyRentRupees: z.number().positive(),
  depositRupees: z.number().min(0),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
});

export async function getLandlordPortfolio(userId: string) {
  const [properties, tenancies] = await Promise.all([
    db.property.findMany({
      where: { ownerId: userId, deletedAt: null },
      select: { id: true, subType: true, city: true, locality: true, areaValue: true, areaUnit: true },
    }),
    db.tenancy.findMany({
      where: { OR: [{ landlordId: userId }, { tenantId: userId }] },
      include: {
        property: { select: { id: true, subType: true, city: true, locality: true } },
        rentSchedules: { orderBy: { dueDate: "asc" } },
        maintenance: { orderBy: { createdAt: "desc" } },
        inspections: { orderBy: { checkedAt: "desc" } },
        deposits: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const activeTenancies = tenancies.filter((t) => t.status === "ACTIVE").length;
  const occupancyPct = properties.length > 0 ? Math.round((activeTenancies / properties.length) * 100) : 0;

  return {
    properties,
    occupancyPct,
    tenancies: tenancies.map((t) => ({
      ...t,
      monthlyRentRupees: Money.fromPaisa(t.monthlyRentPaisa).toWholeRupees(),
      depositRupees: Money.fromPaisa(t.depositPaisa).toWholeRupees(),
      rentSchedules: t.rentSchedules.map((r) => ({
        ...r,
        amountRupees: Money.fromPaisa(r.amountPaisa).toWholeRupees(),
      })),
      maintenance: t.maintenance.map((m) => ({
        ...m,
        costRupees: Money.fromPaisa(m.costPaisa).toWholeRupees(),
      })),
      deposits: t.deposits.map((d) => ({
        ...d,
        amountRupees: Money.fromPaisa(d.amountPaisa).toWholeRupees(),
        deductionRupees: Money.fromPaisa(d.deductionPaisa).toWholeRupees(),
      })),
    })),
  };
}

export async function createTenancy(landlordId: string, input: z.infer<typeof CreateTenancySchema>) {
  const prop = await db.property.findUnique({ where: { id: input.propertyId } });
  if (!prop || prop.ownerId !== landlordId) {
    throw new AppError("FORBIDDEN", "You do not own this property", 403);
  }

  const rentPaisa = Money.fromRupees(input.monthlyRentRupees).paisa;
  const depositPaisa = Money.fromRupees(input.depositRupees).paisa;
  const start = new Date(input.startDate);

  // Create initial 3 monthly rent schedule entries
  const schedules = [0, 1, 2].map((monthOffset) => {
    const due = new Date(start);
    due.setMonth(due.getMonth() + monthOffset);
    return { dueDate: due, amountPaisa: rentPaisa, status: "DUE" };
  });

  return db.tenancy.create({
    data: {
      propertyId: prop.id,
      landlordId,
      tenantName: input.tenantName,
      tenantPhone: input.tenantPhone,
      monthlyRentPaisa: rentPaisa,
      depositPaisa,
      startDate: start,
      endDate: new Date(input.endDate),
      rentSchedules: { create: schedules },
      deposits: { create: { amountPaisa: depositPaisa, status: "HELD" } },
    },
  });
}

export async function createMaintenanceRequest(
  landlordId: string,
  input: { tenancyId: string; title: string; description?: string; provider?: string; costRupees?: number },
) {
  const tenancy = await db.tenancy.findUnique({ where: { id: input.tenancyId } });
  if (!tenancy || tenancy.landlordId !== landlordId) {
    throw new AppError("FORBIDDEN", "Not authorized to modify this tenancy", 403);
  }
  return db.maintenanceRequest.create({
    data: {
      tenancyId: tenancy.id,
      title: input.title.trim(),
      description: input.description?.trim() || "Maintenance request",
      provider: input.provider?.trim() || null,
      costPaisa: Money.fromRupees(input.costRupees || 0).paisa,
    },
  });
}

export async function markRentSchedulePaid(landlordId: string, scheduleId: string) {
  const schedule = await db.rentSchedule.findUnique({
    where: { id: scheduleId },
    include: { tenancy: { select: { landlordId: true } } },
  });
  if (!schedule || schedule.tenancy.landlordId !== landlordId) {
    throw new AppError("FORBIDDEN", "Not authorized to update this rent schedule", 403);
  }
  return db.rentSchedule.update({
    where: { id: schedule.id },
    data: { status: "PAID", paidAt: new Date() },
  });
}

export async function settleSecurityDeposit(
  landlordId: string,
  depositId: string,
  deductionRupees: number = 0,
) {
  const dep = await db.securityDeposit.findUnique({
    where: { id: depositId },
    include: { tenancy: { select: { landlordId: true } } },
  });
  if (!dep || dep.tenancy.landlordId !== landlordId) {
    throw new AppError("FORBIDDEN", "Not authorized to settle this security deposit", 403);
  }
  const deductionPaisa = Money.fromRupees(Math.max(0, deductionRupees)).paisa;
  if (deductionPaisa > dep.amountPaisa) {
    throw new AppError("INVALID_DEDUCTION", "Deduction cannot exceed deposit held", 400);
  }
  return db.securityDeposit.update({
    where: { id: dep.id },
    data: {
      deductionPaisa,
      status: deductionPaisa > 0n ? "DEDUCTED" : "REFUNDED",
    },
  });
}
