import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { verifyAuditChain } from "@/lib/audit";
import { decideVerificationCase, submitVerificationCase } from "@/modules/verification/service";
import { requestAccountDeletion } from "@/modules/users/service";
import { AuthContextUser } from "@/lib/authz";

describe("Verification revocation, legal holds & audit integrity (TC-012, TC-020)", () => {
  it("verifies hash-chained audit log integrity", async () => {
    const res = await verifyAuditChain();
    expect(res.valid).toBe(true);
    expect(res.checkedCount).toBeGreaterThan(0);
  });

  it("grants and revokes badge with dual approval and audit trail (TC-012)", async () => {
    const requester = await db.user.findUnique({ where: { email: "customer@zameenzone.pk" } });
    const verifier = await db.user.findUnique({ where: { email: "verifier@zameenzone.pk" } });
    const admin = await db.user.findUnique({ where: { email: "admin@zameenzone.pk" } });

    const reqAuth: AuthContextUser = {
      id: requester!.id,
      email: requester!.email,
      status: "ACTIVE",
      roles: [{ role: "CUSTOMER", organizationId: null }],
      mfaEnabled: false,
      mfaVerified: false,
      verificationLevel: 2,
    };
    const verAuth: AuthContextUser = {
      id: verifier!.id,
      email: verifier!.email,
      status: "ACTIVE",
      roles: [{ role: "VERIFIER", organizationId: null }],
      mfaEnabled: true,
      mfaVerified: true,
      verificationLevel: 5,
    };
    const adminAuth: AuthContextUser = {
      id: admin!.id,
      email: admin!.email,
      status: "ACTIVE",
      roles: [{ role: "ADMIN", organizationId: null }],
      mfaEnabled: true,
      mfaVerified: true,
      verificationLevel: 5,
    };

    const vCase = await submitVerificationCase(reqAuth, {
      targetLevel: "DOCUMENT_REVIEWED",
      docType: "FARD",
      storageKey: "private/test-fard.pdf",
      mimeType: "application/pdf",
    });

    // BR-023: integration failure must not yield verified badge
    await expect(
      decideVerificationCase(verAuth, vCase.id, {
        decision: "APPROVE_BADGE",
        notes: "Test failure",
        simulateIntegrationDown: true,
      }),
    ).rejects.toThrow();

    const approved = await decideVerificationCase(verAuth, vCase.id, {
      decision: "APPROVE_BADGE",
      notes: "Fard checked",
    });
    expect((approved as { status: string }).status).toBe("APPROVED_BADGE");

    // Step 1 revoke by verifier -> dual approval pending
    const rev1 = await decideVerificationCase(verAuth, vCase.id, {
      decision: "REVOKE",
      notes: "Disputed document",
    });
    expect((rev1 as { status: string }).status).toBe("PENDING_DUAL_APPROVAL");

    // Step 2 approve revoke by admin
    const rev2 = await decideVerificationCase(adminAuth, vCase.id, {
      decision: "REVOKE",
      notes: "Confirmed revocation",
      approvalRequestId: (rev1 as { approvalRequestId: string }).approvalRequestId,
    });
    expect((rev2 as { status: string }).status).toBe("REVOKED");

    const activeBadges = await db.badgeGrant.count({ where: { requestId: vCase.id, active: true } });
    expect(activeBadges).toBe(0);
  });

  it("blocks deletion when user is under active legal hold (TC-020)", async () => {
    const user = await db.user.findUnique({ where: { email: "seller@zameenzone.pk" } });
    const hold = await db.legalHold.create({
      data: {
        targetType: "USER",
        targetId: user!.id,
        reason: "Active regulatory inquiry",
        createdBy: "compliance-officer",
      },
    });

    const delRes = await requestAccountDeletion(user!.id, "Testing hold");
    expect(delRes.status).toBe("BLOCKED_LEGAL_HOLD");

    await db.legalHold.update({ where: { id: hold.id }, data: { active: false, releasedAt: new Date() } });
  });
});
