import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { verifyAuditChain, writeAuditLog } from "@/lib/audit";
import { ROLES, Role, STAFF_ROLES } from "@/lib/constants";
import { Money } from "@/lib/money";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { hashPassword } from "@/modules/auth/service";
import { getAdapters } from "@/adapters/registry";
import { getEnv, resolveEmailProviderConfig } from "@/lib/env";

export const GrantRoleSchema = z.object({
  targetUserId: z.string().min(1),
  role: z.enum(ROLES),
  organizationId: z.string().nullable().optional(),
  approvalRequestId: z.string().optional(),
});

export const InviteStaffSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(100),
  role: z.enum(["VERIFIER", "FINANCE", "SUPPORT", "CMS_EDITOR", "COMPLIANCE", "AUDITOR", "ADMIN"]),
  organizationId: z.string().nullable().optional(),
});

const PRIVILEGED_ROLES = new Set<Role>(["ADMIN", "COMPLIANCE", "FINANCE", "VERIFIER", "AUDITOR"]);

export async function getAdminOverview(user: AuthContextUser) {
  if (!can(user, "admin:health_read") && !can(user, "admin:audit_read")) {
    throw new AppError("FORBIDDEN", "Admin, compliance, or auditor role required", 403);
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
    coupons,
    auditLogs,
    auditChain,
    jobRuns,
  ] = await Promise.all([
    db.user.count({ where: { deletedAt: null } }),
    db.listing.count({ where: { deletedAt: null } }),
    db.listing.count({ where: { status: "PUBLISHED", deletedAt: null } }),
    db.listing.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, deletedAt: null } }),
    db.fraudReport.count({ where: { status: "OPEN" } }),
    db.approvalRequest.findMany({
      where: {
        status: "PENDING",
        // SRS §30: Admin does not manage raw finance refunds
        ...(user.roles.some((r) => r.role === "FINANCE")
          ? {}
          : { actionType: { not: "REFUND_PAYMENT" } }),
      },
      orderBy: { createdAt: "desc" },
    }),
    db.featureFlag.findMany({ orderBy: { key: "asc" } }),
    db.systemConfig.findMany({ orderBy: { key: "asc" } }),
    db.packagePlan.findMany({ orderBy: { monthlyPaisa: "asc" } }),
    db.coupon.findMany({ orderBy: { code: "asc" } }),
    db.auditLog.findMany({ orderBy: { seq: "desc" }, take: 50 }),
    verifyAuditChain(),
    db.jobRun.findMany({ orderBy: { ranAt: "desc" }, take: 15 }),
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
    coupons,
    auditLogs,
    auditChain,
    jobRuns,
  };
}

export async function listUsersForAdmin(actor: AuthContextUser, search?: string) {
  if (!can(actor, "admin:user_suspend") && !can(actor, "admin:role_grant")) {
    throw new AppError("FORBIDDEN", "Not authorized to manage users", 403);
  }

  const users = await db.user.findMany({
    where: {
      deletedAt: null,
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: "insensitive" } },
              { fullName: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      status: true,
      emailVerified: true,
      mfaEnabled: true,
      mustChangePassword: true,
      mustEnrollMfa: true,
      verificationLevel: true,
      createdAt: true,
      roles: {
        where: { isActive: true },
        select: { id: true, role: true, organizationId: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return users;
}

export async function updateUserStatusByAdmin(
  actor: AuthContextUser,
  targetUserId: string,
  status: "ACTIVE" | "SUSPENDED",
  reason: string,
) {
  if (!can(actor, "admin:user_suspend")) {
    throw new AppError("FORBIDDEN", "Not authorized to suspend or activate users", 403);
  }
  if (targetUserId === actor.id) {
    throw new AppError("CANNOT_SUSPEND_SELF", "Cannot suspend your own account", 400);
  }

  const target = await db.user.findUnique({ where: { id: targetUserId } });
  if (!target || target.deletedAt) {
    throw new AppError("NOT_FOUND", "User not found", 404);
  }

  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: targetUserId }, data: { status } });
    if (status === "SUSPENDED") {
      await tx.session.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  });

  await writeAuditLog({
    actorId: actor.id,
    action: status === "SUSPENDED" ? "USER_SUSPENDED" : "USER_ACTIVATED",
    resourceType: "User",
    resourceId: targetUserId,
    payload: { reason },
  });

  return { userId: targetUserId, status };
}

async function dispatchStaffInvitation(params: {
  actorId: string;
  email: string;
  fullName: string;
  role: Role;
  organizationId: string | null;
}) {
  const existing = await db.user.findUnique({ where: { email: params.email } });
  if (existing) {
    throw new AppError("EMAIL_EXISTS", "A user with this email already exists", 409);
  }

  const randomPwHash = await hashPassword(generateOpaqueToken(24) + "A1!");
  const setupToken = generateOpaqueToken(32);
  const setupTokenHash = sha256Hex(setupToken);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: params.email,
        passwordHash: randomPwHash,
        fullName: params.fullName,
        emailVerified: true,
        mfaEnabled: false,
        mustChangePassword: true,
        mustEnrollMfa: true,
        status: "ACTIVE",
        verificationLevel: 4,
        profile: { create: { city: "Sahiwal" } },
        preferences: { create: { locale: "en", marlaSqFt: 225 } },
        roles: {
          create: {
            role: params.role,
            organizationId: params.organizationId,
            grantedById: params.actorId,
          },
        },
      },
    });

    await tx.passwordSetupToken.create({
      data: {
        userId: user.id,
        tokenHash: setupTokenHash,
        purpose: "STAFF_INVITE",
        expiresAt,
      },
    });

    const invitation = await tx.staffInvitation.create({
      data: {
        email: params.email,
        fullName: params.fullName,
        role: params.role,
        organizationId: params.organizationId,
        invitedById: params.actorId,
        tokenHash: setupTokenHash,
        expiresAt,
      },
    });

    return { user, invitation };
  });

  const env = getEnv();
  const adminBaseUrl = (env.ADMIN_APP_URL || env.NEXT_PUBLIC_APP_URL).replace(/\/+$/, "");
  const setupUrl = `${adminBaseUrl}/en/set-password?token=${encodeURIComponent(setupToken)}`;

  try {
    await getAdapters().emailSender.send({
      to: params.email,
      subject: `ZAMEENZONE Staff Invitation (${params.role})`,
      text: `Hello ${params.fullName},\n\nYou have been invited to ZAMEENZONE with role ${params.role}.\nSet your password and enroll mandatory TOTP MFA using this link:\n${setupUrl}\n`,
      meta: { purpose: "STAFF_INVITE", role: params.role },
    });
  } catch (err) {
    await db
      .$transaction(async (tx) => {
        await tx.staffInvitation.delete({ where: { id: created.invitation.id } });
        await tx.user.delete({ where: { id: created.user.id } });
      })
      .catch(() => {});
    throw err;
  }

  await writeAuditLog({
    actorId: params.actorId,
    action: "STAFF_INVITED",
    resourceType: "StaffInvitation",
    resourceId: created.invitation.id,
    payload: { email: params.email, role: params.role },
  });

  return {
    status: "INVITED" as const,
    invitationId: created.invitation.id,
    userId: created.user.id,
  };
}

export async function inviteStaffMember(
  actor: AuthContextUser,
  input: z.infer<typeof InviteStaffSchema>,
) {
  if (!can(actor, "admin:role_grant")) {
    throw new AppError("FORBIDDEN", "Not authorized to invite staff members", 403);
  }

  const existingUser = await db.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    throw new AppError("EMAIL_EXISTS", "A user with this email already exists", 409);
  }

  // Dual approval required for privileged staff roles when >=2 active admin/compliance officers exist
  if (PRIVILEGED_ROLES.has(input.role as Role)) {
    const activeApprovers = await db.userRole.findMany({
      where: {
        role: { in: ["ADMIN", "COMPLIANCE"] },
        isActive: true,
        user: { status: "ACTIVE", deletedAt: null },
      },
      distinct: ["userId"],
      select: { userId: true },
    });

    if (activeApprovers.length >= 2) {
      const req = await db.approvalRequest.create({
        data: {
          actionType: "INVITE_STAFF",
          targetType: "StaffInvitation",
          targetId: input.email,
          payloadJson: JSON.stringify({
            email: input.email,
            fullName: input.fullName,
            role: input.role,
            organizationId: input.organizationId ?? null,
          }),
          requesterId: actor.id,
          status: "PENDING",
        },
      });
      await writeAuditLog({
        actorId: actor.id,
        action: "STAFF_INVITE_REQUESTED",
        resourceType: "ApprovalRequest",
        resourceId: req.id,
        payload: { email: input.email, role: input.role },
      });
      return { status: "PENDING_DUAL_APPROVAL" as const, approvalRequestId: req.id };
    }
  }

  return dispatchStaffInvitation({
    actorId: actor.id,
    email: input.email,
    fullName: input.fullName,
    role: input.role,
    organizationId: input.organizationId ?? null,
  });
}

export async function listStaffInvitations(actor: AuthContextUser) {
  if (!can(actor, "admin:role_grant") && !can(actor, "admin:health_read")) {
    throw new AppError("FORBIDDEN", "Not authorized to view invitations", 403);
  }
  return db.staffInvitation.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function revokeStaffInvitation(actor: AuthContextUser, invitationId: string) {
  if (!can(actor, "admin:role_grant")) {
    throw new AppError("FORBIDDEN", "Not authorized to revoke invitations", 403);
  }
  const inv = await db.staffInvitation.findUnique({ where: { id: invitationId } });
  if (!inv) throw new AppError("NOT_FOUND", "Invitation not found", 404);
  const updated = await db.staffInvitation.update({
    where: { id: invitationId },
    data: { revokedAt: new Date() },
  });
  await writeAuditLog({
    actorId: actor.id,
    action: "STAFF_INVITE_REVOKED",
    resourceType: "StaffInvitation",
    resourceId: invitationId,
  });
  return updated;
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

  return resolveApprovalRequest(actor, input.approvalRequestId, "APPROVE");
}

export async function resolveApprovalRequest(
  actor: AuthContextUser,
  approvalRequestId: string,
  decision: "APPROVE" | "REJECT",
  reason?: string,
) {
  const approval = await db.approvalRequest.findUnique({ where: { id: approvalRequestId } });
  if (!approval || approval.status !== "PENDING") {
    throw new AppError("NOT_FOUND", "Pending approval request not found", 404);
  }
  if (approval.requesterId === actor.id) {
    throw new AppError("DUAL_APPROVAL_REQUIRED", "Dual approval requires a second authorized officer", 403);
  }

  // Enforce SRS §30 role separation per actionType
  if (approval.actionType === "REFUND_PAYMENT") {
    if (!can(actor, "finance:refund")) {
      throw new AppError("FORBIDDEN", "Only Finance officers can approve/reject payment refunds", 403);
    }
  } else if (approval.actionType === "REVOKE_BADGE") {
    if (!can(actor, "verification:revoke")) {
      throw new AppError("FORBIDDEN", "Not authorized to resolve badge revocations", 403);
    }
  } else {
    if (!can(actor, "admin:role_grant")) {
      throw new AppError("FORBIDDEN", "Not authorized to resolve role/invite approvals", 403);
    }
  }

  if (decision === "REJECT") {
    const rejected = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "ApprovalRequest" WHERE id = ${approval.id} FOR UPDATE`;
      const fresh = await tx.approvalRequest.findUnique({ where: { id: approval.id } });
      if (!fresh || fresh.status !== "PENDING") {
        throw new AppError("CONFLICT", "Approval request already resolved", 409);
      }
      return tx.approvalRequest.update({
        where: { id: approval.id },
        data: { status: "REJECTED", approverId: actor.id, reason: reason ?? "Rejected", resolvedAt: new Date() },
      });
    });
    await writeAuditLog({
      actorId: actor.id,
      action: "APPROVAL_REQUEST_REJECTED",
      resourceType: "ApprovalRequest",
      resourceId: approval.id,
      payload: { actionType: approval.actionType, reason },
    });
    return { status: "REJECTED", id: rejected.id };
  }

  if (approval.actionType === "GRANT_PRIVILEGED_ROLE") {
    const payload = JSON.parse(approval.payloadJson) as { role: Role; organizationId: string | null };
    const isStaffGrant = STAFF_ROLES.includes(payload.role);
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "ApprovalRequest" WHERE id = ${approval.id} FOR UPDATE`;
      const fresh = await tx.approvalRequest.findUnique({ where: { id: approval.id } });
      if (!fresh || fresh.status !== "PENDING") {
        throw new AppError("CONFLICT", "Approval request already resolved", 409);
      }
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
      if (isStaffGrant) {
        await tx.user.update({
          where: { id: approval.targetId },
          data: { mustEnrollMfa: true },
        });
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

  if (approval.actionType === "INVITE_STAFF") {
    const payload = JSON.parse(approval.payloadJson) as {
      email: string;
      fullName: string;
      role: Role;
      organizationId: string | null;
    };
    const res = await dispatchStaffInvitation({
      actorId: actor.id,
      email: payload.email,
      fullName: payload.fullName,
      role: payload.role,
      organizationId: payload.organizationId,
    });
    await db.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "APPROVED", approverId: actor.id, resolvedAt: new Date() },
    });
    return { ...res, approvalStatus: "APPROVED" };
  }

  throw new AppError("UNSUPPORTED_APPROVAL", `Use dedicated endpoint for ${approval.actionType}`, 400);
}

export async function listPrivacyGovernance(actor: AuthContextUser) {
  if (!can(actor, "privacy:legal_hold")) {
    throw new AppError("FORBIDDEN", "Compliance or Admin role required", 403);
  }
  const [exports, deletions, legalHolds] = await Promise.all([
    db.dataExportRequest.findMany({
      select: { id: true, userId: true, status: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.deletionRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.legalHold.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  return { exports, deletions, legalHolds };
}

export async function createLegalHold(
  actor: AuthContextUser,
  input: { targetType: "USER" | "LISTING" | "PAYMENT" | "VERIFICATION"; targetId: string; reason: string },
) {
  if (!can(actor, "privacy:legal_hold")) {
    throw new AppError("FORBIDDEN", "Compliance or Admin role required", 403);
  }
  const hold = await db.legalHold.create({
    data: {
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      active: true,
      createdBy: actor.id,
    },
  });
  await writeAuditLog({
    actorId: actor.id,
    action: "LEGAL_HOLD_CREATED",
    resourceType: "LegalHold",
    resourceId: hold.id,
    payload: input,
  });
  return hold;
}

export async function releaseLegalHold(actor: AuthContextUser, holdId: string) {
  if (!can(actor, "privacy:legal_hold")) {
    throw new AppError("FORBIDDEN", "Compliance or Admin role required", 403);
  }
  const updated = await db.legalHold.update({
    where: { id: holdId },
    data: { active: false, releasedAt: new Date() },
  });
  await writeAuditLog({
    actorId: actor.id,
    action: "LEGAL_HOLD_RELEASED",
    resourceType: "LegalHold",
    resourceId: holdId,
  });
  return updated;
}

export async function getAdminHealth(actor: AuthContextUser) {
  if (!can(actor, "admin:health_read")) {
    throw new AppError("FORBIDDEN", "Admin or Compliance role required", 403);
  }
  const start = Date.now();
  await db.$queryRaw`SELECT 1`;
  const dbLatencyMs = Date.now() - start;
  const env = getEnv();
  const emailCfg = resolveEmailProviderConfig(env);
  const [auditChain, lastJob, locCount, taxCount, planCount, flagCount] = await Promise.all([
    verifyAuditChain(),
    db.jobRun.findFirst({ orderBy: { ranAt: "desc" } }),
    db.locationNode.count(),
    db.propertyTaxonomy.count(),
    db.packagePlan.count(),
    db.featureFlag.count(),
  ]);

  let migrationsApplied = false;
  let pendingMigrations = 0;
  try {
    const applied = await db.$queryRaw<Array<{ migration_name: string; finished_at: Date | null }>>`
      SELECT migration_name, finished_at FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    `;
    migrationsApplied = applied.length > 0;
    pendingMigrations = Math.max(0, 2 - applied.length);
  } catch {
    migrationsApplied = false;
  }

  return {
    status: "ok",
    surface: env.APP_SURFACE,
    nodeEnv: env.NODE_ENV,
    dbConnected: true,
    dbLatencyMs,
    migrationsApplied,
    pendingMigrations,
    referenceDataReady: locCount >= 15 && taxCount >= 10 && planCount >= 4 && flagCount >= 5,
    auditChain,
    lastJob,
    integrations: {
      emailConfigured: emailCfg.ok && emailCfg.mode !== "outbox",
      emailProvider: emailCfg.ok ? emailCfg.mode : "unconfigured",
      emailWarning:
        emailCfg.ok && emailCfg.mode === "resend" && emailCfg.isOnboardingSender
          ? "Using onboarding@resend.dev (only reaches Resend account owner)"
          : null,
      s3Configured: Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID),
      blobConfigured: Boolean(env.BLOB_READ_WRITE_TOKEN),
      redisConfigured: Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
      cronConfigured: Boolean(env.CRON_SECRET && env.CRON_SECRET.length >= 16),
      secretsConfigured:
        Boolean(env.APP_SECRET && env.ADMIN_SESSION_SECRET && env.APP_SECRET !== env.ADMIN_SESSION_SECRET) &&
        /^[0-9a-fA-F]{64}$/.test(env.ENCRYPTION_KEY),
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
    },
  };
}
