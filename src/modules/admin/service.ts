import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { verifyAuditChain, writeAuditLog } from "@/lib/audit";
import { ROLES, Role } from "@/lib/constants";
import { Money } from "@/lib/money";

export const GrantRoleSchema = z.object({
  targetUserId: z.string().min(1),
  role: z.enum(ROLES),
  organizationId: z.string().nullable().optional(),
  approvalRequestId: z.string().optional(),
});

export async function getAdminOverview(user: AuthContextUser) {
  if (!can(user, "admin:health_read") && !can(user, "admin:audit_read")) {
    throw new AppError("FORBIDDEN", "Admin or auditor role required", 403);
  }

  const [
    usersCount,
    listingsCount,
    publishedCount,
    moderationPending,
    openFraudReports,
    pendingApprovals,
    flags,
    configs,
    packages,
    auditLogs,
    auditChain,
  ] = await Promise.all([
    db.user.count(),
    db.listing.count(),
    db.listing.count({ where: { status: "PUBLISHED" } }),
    db.listing.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
    db.fraudReport.count({ where: { status: "OPEN" } }),
    db.approvalRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" } }),
    db.featureFlag.findMany({ orderBy: { key: "asc" } }),
    db.systemConfig.findMany({ orderBy: { key: "asc" } }),
    db.packagePlan.findMany({ orderBy: { monthlyPaisa: "asc" } }),
    db.auditLog.findMany({ orderBy: { seq: "desc" }, take: 50 }),
    verifyAuditChain(),
  ]);

  return {
    stats: {
      usersCount,
      listingsCount,
      publishedCount,
      moderationPending,
      openFraudReports,
    },
    pendingApprovals,
    flags,
    configs,
    packages: packages.map((p) => ({
      ...p,
      monthlyRupees: Money.fromPaisa(p.monthlyPaisa).toWholeRupees(),
    })),
    auditLogs,
    auditChain,
  };
}

/**
 * Dual-approval role grant for privileged roles (FR-ADM-002, FR-ADM-021, SEC-006).
 */
export async function requestOrApproveRoleGrant(
  actor: AuthContextUser,
  input: z.infer<typeof GrantRoleSchema>,
) {
  if (!can(actor, "admin:role_grant")) {
    throw new AppError("FORBIDDEN", "Not authorized to grant roles", 403);
  }

  if (!input.approvalRequestId) {
    const req = await db.approvalRequest.create({
      data: {
        actionType: "GRANT_PRIVILEGED_ROLE",
        targetType: "User",
        targetId: input.targetUserId,
        payloadJson: JSON.stringify({
          role: input.role,
          organizationId: input.organizationId ?? null,
        }),
        requesterId: actor.id,
        status: "PENDING",
      },
    });
    await writeAuditLog({
      actorId: actor.id,
      action: "ROLE_GRANT_REQUESTED",
      resourceType: "ApprovalRequest",
      resourceId: req.id,
      payload: { targetUserId: input.targetUserId, role: input.role },
    });
    return { status: "PENDING_DUAL_APPROVAL", approvalRequestId: req.id };
  }

  const approval = await db.approvalRequest.findUnique({ where: { id: input.approvalRequestId } });
  if (!approval || approval.status !== "PENDING") {
    throw new AppError("NOT_FOUND", "Pending role approval not found", 404);
  }
  if (approval.requesterId === actor.id) {
    throw new AppError("DUAL_APPROVAL_REQUIRED", "Role grant must be approved by a second admin/compliance officer", 403);
  }

  const payload = JSON.parse(approval.payloadJson) as { role: Role; organizationId: string | null };

  await db.$transaction(async (tx) => {
    const existing = await tx.userRole.findFirst({
      where: {
        userId: approval.targetId,
        role: payload.role,
        organizationId: payload.organizationId,
      },
    });
    if (!existing) {
      await tx.userRole.create({
        data: {
          userId: approval.targetId,
          role: payload.role,
          organizationId: payload.organizationId,
          grantedById: actor.id,
        },
      });
    } else {
      await tx.userRole.update({ where: { id: existing.id }, data: { isActive: true } });
    }
    await tx.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "APPROVED", approverId: actor.id, resolvedAt: new Date() },
    });
  });

  await writeAuditLog({
    actorId: actor.id,
    action: "ROLE_GRANTED",
    resourceType: "User",
    resourceId: approval.targetId,
    payload: { role: payload.role },
  });

  return { status: "APPROVED" };
}
