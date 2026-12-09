import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { verifyAuditChain } from "@/lib/audit";
import { decideVerificationCase, submitVerificationCase } from "@/modules/verification/service";
import { requestAccountDeletion } from "@/modules/users/service";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestUser } from "../helpers/factories";

describe("Verification revocation, legal holds & audit integrity (TC-012, TC-020)", () => {
  beforeAll(async () => {
    await resetTestDatabase();
  });

  it("grants and revokes badge with dual approval and verifies hash-chained audit log integrity (TC-012)", async () => {
    const requester = await createTestUser({ role: "CUSTOMER" });
    const verifier = await createTestUser({ role: "VERIFIER", mfaEnabled: true });
    const admin = await createTestUser({ role: "ADMIN", mfaEnabled: true });

    const vCase = await submitVerificationCase(requester.authUser, {
      targetLevel: "DOCUMENT_REVIEWED",
      docType: "FARD",
      storageKey: "private/test-fard.pdf",
      mimeType: "application/pdf",
    });

    // BR-023: integration failure must not yield verified badge
    await expect(
      decideVerificationCase(verifier.authUser, vCase.id, {
        decision: "APPROVE_BADGE",
        notes: "Test failure",
        simulateIntegrationDown: true,
      }),
    ).rejects.toThrow();

    const approved = await decideVerificationCase(verifier.authUser, vCase.id, {
      decision: "APPROVE_BADGE",
      notes: "Fard checked",
    });
    expect((approved as { status: string }).status).toBe("APPROVED_BADGE");

    // Step 1 revoke by verifier -> dual approval pending
    const rev1 = await decideVerificationCase(verifier.authUser, vCase.id, {
      decision: "REVOKE",
      notes: "Disputed document",
    });
    expect((rev1 as { status: string }).status).toBe("PENDING_DUAL_APPROVAL");

    // Step 2 approve revoke by admin
    const rev2 = await decideVerificationCase(admin.authUser, vCase.id, {
      decision: "REVOKE",
      notes: "Confirmed revocation",
      approvalRequestId: (rev1 as { approvalRequestId: string }).approvalRequestId,
    });
    expect((rev2 as { status: string }).status).toBe("REVOKED");

    const activeBadges = await db.badgeGrant.count({ where: { requestId: vCase.id, active: true } });
    expect(activeBadges).toBe(0);

    const chainRes = await verifyAuditChain();
    expect(chainRes.valid).toBe(true);
    expect(chainRes.checkedCount).toBeGreaterThan(0);
  });

  it("blocks deletion when user is under active legal hold (TC-020)", async () => {
    const seller = await createTestUser({ role: "CUSTOMER" });
    const hold = await db.legalHold.create({
      data: {
        targetType: "USER",
        targetId: seller.user.id,
        reason: "Active regulatory inquiry",
        createdBy: "compliance-officer",
      },
    });

    const delRes = await requestAccountDeletion(seller.user.id, "Testing hold");
    expect(delRes.status).toBe("BLOCKED_LEGAL_HOLD");

    await db.legalHold.update({ where: { id: hold.id }, data: { active: false, releasedAt: new Date() } });
  });
});
