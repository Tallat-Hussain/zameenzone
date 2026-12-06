import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { writeAuditLog } from "@/lib/audit";
import { hashPassword } from "@/modules/auth/service";

export const CreateBranchSchema = z.object({
  organizationId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().min(4).max(200),
  phone: z.string().trim().optional(),
  isHeadOffice: z.boolean().default(false),
});

export const AddEmployeeSchema = z.object({
  organizationId: z.string().min(1),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().optional(),
  password: z.string().min(8),
  branchId: z.string().optional(),
  title: z.string().trim().max(80).optional(),
  roleInOrg: z.enum(["MANAGER", "AGENT", "STAFF"]).default("AGENT"),
  permissions: z.array(z.string()).default(["listings:manage", "crm:manage"]),
});

export async function listPublicAgencies(city?: string) {
  return db.organization.findMany({
    where: {
      type: "AGENCY",
      ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
    },
    include: {
      branches: true,
      _count: { select: { listings: { where: { status: "PUBLISHED" } }, members: true } },
    },
    orderBy: [{ verificationStatus: "desc" }, { ratingAvg: "desc" }],
  });
}

export async function getUserOrganizations(userId: string) {
  return db.organization.findMany({
    where: {
      OR: [
        { members: { some: { userId, active: true } } },
        { roles: { some: { userId, isActive: true } } },
      ],
    },
    include: {
      branches: { orderBy: { createdAt: "asc" } },
      members: {
        where: { active: true },
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true } },
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getAgencyDetail(slugOrId: string) {
  const org = await db.organization.findFirst({
    where: { OR: [{ id: slugOrId }, { slug: slugOrId }] },
    include: {
      branches: true,
      members: {
        where: { active: true },
        include: { user: { select: { id: true, fullName: true, verificationLevel: true } } },
      },
      listings: {
        where: { status: "PUBLISHED", deletedAt: null },
        include: { property: true, media: { take: 1 } },
        take: 12,
      },
    },
  });
  if (!org) throw new AppError("NOT_FOUND", "Organization not found", 404);
  return org;
}

export async function createBranch(actorId: string, input: z.infer<typeof CreateBranchSchema>) {
  const branch = await db.agencyBranch.create({
    data: {
      organizationId: input.organizationId,
      name: input.name,
      city: input.city,
      address: input.address,
      phone: input.phone ?? null,
      isHeadOffice: input.isHeadOffice,
    },
  });
  await writeAuditLog({
    actorId,
    action: "BRANCH_CREATED",
    resourceType: "AgencyBranch",
    resourceId: branch.id,
    payload: { organizationId: input.organizationId, name: input.name },
  });
  return branch;
}

export async function addOrganizationEmployee(actorId: string, input: z.infer<typeof AddEmployeeSchema>) {
  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError("EMAIL_EXISTS", "A user with this email already exists", 409);
  }
  const passwordHash = await hashPassword(input.password);

  const member = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        fullName: input.fullName,
        emailVerified: true,
        verificationLevel: 2,
        profile: { create: {} },
        preferences: { create: {} },
        roles: {
          create: {
            role: "AGENT",
            organizationId: input.organizationId,
            grantedById: actorId,
          },
        },
      },
    });
    return tx.organizationMember.create({
      data: {
        organizationId: input.organizationId,
        userId: user.id,
        branchId: input.branchId ?? null,
        title: input.title ?? "Property Consultant",
        roleInOrg: input.roleInOrg,
        permissions: JSON.stringify(input.permissions),
      },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
  });

  await writeAuditLog({
    actorId,
    action: "EMPLOYEE_ADDED",
    resourceType: "OrganizationMember",
    resourceId: member.id,
    payload: { organizationId: input.organizationId, roleInOrg: input.roleInOrg },
  });

  return member;
}
