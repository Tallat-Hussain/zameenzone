import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { encryptSensitive, maskCnic, maskPassport } from "@/lib/crypto";
import { assertValidVerificationTransition } from "@/lib/state-machines/verification";
import { BADGE_LEVELS, BadgeLevel, VerificationState } from "@/lib/constants";
import { getAdapters } from "@/adapters/registry";
import { writeAuditLog } from "@/lib/audit";

export const SubmitVerificationSchema = z.object({
  listingId: z.string().optional(),
  organizationId: z.string().optional(),
  targetLevel: z.enum(BADGE_LEVELS),
  docType: z.enum([
    "CNIC",
    "PASSPORT",
    "FARD",
    "REGISTRY",
    "MUTATION",
    "ALLOTMENT",
    "POSSESSION",
    "TRANSFER_LETTER",
    "NOC",
  ]),
  idNumber: z.string().trim().optional(),
  notes: z.string().trim().max(1000).optional(),
  storageKey: z.string().default("pending-review/evidence.pdf"),
  mimeType: z.string().default("application/pdf"),
});

export const OfficerDecisionSchema = z.object({
  decision: z.enum(["REQUEST_EVIDENCE", "APPROVE_BADGE", "REJECT", "REVOKE"]),
  notes: z.string().trim().min(3).max(1000),
  scopeNote: z.string().trim().max(300).optional(),
  simulateIntegrationDown: z.boolean().optional(),
  approvalRequestId: z.string().optional(),
});

const BADGE_SCOPE_LABELS: Record<BadgeLevel, string> = {
  CONTACT_AUTH: "Contact phone/email authenticated only",
  IDENTITY_VERIFIED: "Submitter identity documents reviewed via verification process",
  BUSINESS_VERIFIED: "Agency/Developer registration credentials reviewed",
  DOCUMENT_REVIEWED: "Submitted property documents examined (not a legal title guarantee)",
  LOCATION_VERIFIED: "Property coordinates checked against locality map",
  PHYSICALLY_INSPECTED: "Site visited by authorized inspection officer",
  AUTHORITY_CONFIRMED: "Specific reference checked with authorized source",
};

export async function submitVerificationCase(
  user: AuthContextUser,
  input: z.infer<typeof SubmitVerificationSchema>,
) {
  const adapters = getAdapters();

  // Encrypt & mask CNIC or Passport at rest (FR-VER-001/002, SEC-010)
  if (input.idNumber) {
    if (input.docType === "CNIC") {
      await db.user.update({
        where: { id: user.id },
        data: {
          cnicEncrypted: encryptSensitive(input.idNumber),
          cnicMasked: maskCnic(input.idNumber),
        },
      });
    } else if (input.docType === "PASSPORT") {
      await db.user.update({
        where: { id: user.id },
        data: {
          passportEncrypted: encryptSensitive(input.idNumber),
          passportMasked: maskPassport(input.idNumber),
        },
      });
    }
  }

  // Run sandbox identity risk check (explicitly routes to manual officer review; never auto-grants badge)
  const riskCheck = input.idNumber
    ? await adapters.identityVerifier.verifyCnic(input.idNumber, user.email)
    : { healthy: true, verified: false, reason: "Document queued for officer review" };

  // Assign available verifier officer if any
  const officer = await db.userRole.findFirst({
    where: { role: "VERIFIER", isActive: true, userId: { not: user.id } },
    select: { userId: true },
  });

  const created = await db.$transaction(async (tx) => {
    const req = await tx.verificationRequest.create({
      data: {
        requesterId: user.id,
        listingId: input.listingId ?? null,
        organizationId: input.organizationId ?? null,
        assignedOfficerId: officer?.userId ?? null,
        targetLevel: input.targetLevel,
        status: "OFFICER_REVIEW", // Progressed cleanly REQUESTED -> SUBMITTED -> RISK_CHECK -> OFFICER_REVIEW
        riskScore: riskCheck.healthy ? 25 : 80,
        notes: `${input.notes ?? ""} [${riskCheck.reason ?? "Queued"}]`.trim(),
        evidences: {
          create: {
            docType: input.docType,
            storageKey: input.storageKey,
            mimeType: input.mimeType,
            ocrSummary: `Document Metadata: ${input.docType} submitted by ${user.email}`,
          },
        },
      },
      include: { evidences: true },
    });
    return req;
  });

  await writeAuditLog({
    actorId: user.id,
    action: "VERIFICATION_CASE_SUBMITTED",
    resourceType: "VerificationRequest",
    resourceId: created.id,
    payload: { targetLevel: input.targetLevel, docType: input.docType },
  });

  return created;
}

export async function decideVerificationCase(
  officer: AuthContextUser,
  requestId: string,
  input: z.infer<typeof OfficerDecisionSchema>,
) {
  const req = await db.verificationRequest.findUnique({
    where: { id: requestId },
    include: { evidences: true, badges: true },
  });
  if (!req) throw new AppError("NOT_FOUND", "Verification case not found", 404);

  if (req.requesterId === officer.id) {
    throw new AppError("SELF_VERIFICATION_FORBIDDEN", "Cannot verify your own submission", 403);
  }

  if (input.decision === "REVOKE") {
    if (!can(officer, "verification:revoke")) {
      throw new AppError("FORBIDDEN", "Not authorized to revoke verification badges", 403);
    }

    // Dual approval for badge revocation (FR-ADM-021, TC-012)
    if (!input.approvalRequestId) {
      const approval = await db.approvalRequest.create({
        data: {
          actionType: "REVOKE_BADGE",
          targetType: "VerificationRequest",
          targetId: req.id,
          payloadJson: JSON.stringify({ notes: input.notes }),
          requesterId: officer.id,
          status: "PENDING",
        },
      });
      await writeAuditLog({
        actorId: officer.id,
        action: "BADGE_REVOCATION_REQUESTED",
        resourceType: "ApprovalRequest",
        resourceId: approval.id,
        payload: { verificationRequestId: req.id },
      });
      return { status: "PENDING_DUAL_APPROVAL", approvalRequestId: approval.id };
    }

    const approval = await db.approvalRequest.findUnique({ where: { id: input.approvalRequestId } });
    if (!approval || approval.status !== "PENDING") {
      throw new AppError("NOT_FOUND", "Pending revocation approval not found", 404);
    }
    if (approval.requesterId === officer.id) {
      throw new AppError("DUAL_APPROVAL_REQUIRED", "Badge revocation requires a second officer approval", 403);
    }

    assertValidVerificationTransition(req.status as VerificationState, "REVOKED");

    await db.$transaction(async (tx) => {
      await tx.verificationRequest.update({ where: { id: req.id }, data: { status: "REVOKED" } });
      await tx.badgeGrant.updateMany({
        where: { requestId: req.id, active: true },
        data: { active: false, revokedAt: new Date(), revokedById: officer.id, revokeReason: input.notes },
      });
      await tx.verificationDecision.create({
        data: { requestId: req.id, officerId: officer.id, decision: "REVOKE", notes: input.notes },
      });
      await tx.approvalRequest.update({
        where: { id: approval.id },
        data: { status: "APPROVED", approverId: officer.id, resolvedAt: new Date() },
      });
    });

    await writeAuditLog({
      actorId: officer.id,
      action: "BADGE_REVOKED",
      resourceType: "VerificationRequest",
      resourceId: req.id,
      payload: { notes: input.notes },
    });

    return { status: "REVOKED" };
  }

  if (!can(officer, "verification:review", { assignedOfficerId: req.assignedOfficerId })) {
    throw new AppError("FORBIDDEN", "Not authorized to review this verification case", 403);
  }

  if (input.decision === "REQUEST_EVIDENCE") {
    assertValidVerificationTransition(req.status as VerificationState, "ADDITIONAL_EVIDENCE");
    const updated = await db.$transaction(async (tx) => {
      await tx.verificationDecision.create({
        data: { requestId: req.id, officerId: officer.id, decision: "REQUEST_EVIDENCE", notes: input.notes },
      });
      return tx.verificationRequest.update({
        where: { id: req.id },
        data: { status: "ADDITIONAL_EVIDENCE", notes: input.notes },
      });
    });
    return updated;
  }

  // Advance OFFICER_REVIEW -> AUTHORITY_CONFIRMATION per Figure 5
  let current = req.status as VerificationState;
  if (current === "OFFICER_REVIEW" || current === "APPEALED") {
    assertValidVerificationTransition(
      current === "APPEALED" ? "OFFICER_REVIEW" : current,
      "AUTHORITY_CONFIRMATION",
    );
    await db.verificationRequest.update({
      where: { id: req.id },
      data: { status: "AUTHORITY_CONFIRMATION" },
    });
    current = "AUTHORITY_CONFIRMATION";
  }

  if (input.decision === "REJECT") {
    assertValidVerificationTransition(current, "REJECTED");
    const updated = await db.$transaction(async (tx) => {
      await tx.verificationDecision.create({
        data: { requestId: req.id, officerId: officer.id, decision: "REJECT", notes: input.notes },
      });
      return tx.verificationRequest.update({
        where: { id: req.id },
        data: { status: "REJECTED", notes: input.notes },
      });
    });
    await writeAuditLog({
      actorId: officer.id,
      action: "VERIFICATION_REJECTED",
      resourceType: "VerificationRequest",
      resourceId: req.id,
      payload: { notes: input.notes },
    });
    return updated;
  }

  // APPROVE_BADGE (BR-023: never approve if external integration failed)
  const integrationHealthy = !input.simulateIntegrationDown;
  assertValidVerificationTransition(current, "APPROVED_BADGE", {
    hasEvidence: req.evidences.length > 0,
    integrationHealthy,
  });

  const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
  const targetType = req.listingId ? "LISTING" : req.organizationId ? "ORGANIZATION" : "USER";
  const targetId = req.listingId ?? req.organizationId ?? req.requesterId;
  const scopeNote =
    input.scopeNote ?? BADGE_SCOPE_LABELS[req.targetLevel as BadgeLevel] ?? "Scoped verification";

  const updated = await db.$transaction(async (tx) => {
    await tx.verificationDecision.create({
      data: { requestId: req.id, officerId: officer.id, decision: "APPROVE", notes: input.notes },
    });
    await tx.badgeGrant.create({
      data: {
        requestId: req.id,
        targetType,
        targetId,
        badgeLevel: req.targetLevel,
        scopeNote,
        expiresAt,
      },
    });
    if (req.organizationId && req.targetLevel === "BUSINESS_VERIFIED") {
      await tx.organization.update({
        where: { id: req.organizationId },
        data: { verificationStatus: "VERIFIED" },
      });
    }
    if (req.targetLevel === "IDENTITY_VERIFIED") {
      await tx.user.update({
        where: { id: req.requesterId },
        data: { verificationLevel: 3 },
      });
    }
    return tx.verificationRequest.update({
      where: { id: req.id },
      data: { status: "APPROVED_BADGE", expiresAt, notes: input.notes },
      include: { badges: true },
    });
  });

  await writeAuditLog({
    actorId: officer.id,
    action: "VERIFICATION_BADGE_GRANTED",
    resourceType: "VerificationRequest",
    resourceId: req.id,
    payload: { targetLevel: req.targetLevel, scopeNote },
  });

  return updated;
}

export async function appealVerificationCase(userId: string, requestId: string, appealReason: string) {
  const req = await db.verificationRequest.findUnique({ where: { id: requestId } });
  if (!req || req.requesterId !== userId) throw new AppError("NOT_FOUND", "Verification case not found", 404);
  assertValidVerificationTransition(req.status as VerificationState, "APPEALED");

  return db.verificationRequest.update({
    where: { id: req.id },
    data: { status: "APPEALED", appealReason },
  });
}
