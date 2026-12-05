import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { getAdapters } from "@/adapters/registry";
import { processPaymentWebhook, requestOrApproveRefund } from "@/modules/billing/service";
import { Money } from "@/lib/money";
import { AuthContextUser } from "@/lib/authz";

const financeOfficerA: AuthContextUser = {
  id: "fin-a",
  email: "fina@test.pk",
  status: "ACTIVE",
  roles: [{ role: "FINANCE", organizationId: null }],
  mfaEnabled: true,
  mfaVerified: true,
  verificationLevel: 5,
};

const financeOfficerB: AuthContextUser = {
  id: "fin-b",
  email: "finb@test.pk",
  status: "ACTIVE",
  roles: [{ role: "FINANCE", organizationId: null }],
  mfaEnabled: true,
  mfaVerified: true,
  verificationLevel: 5,
};

describe("Billing & Payments (TC-009, TC-017)", () => {
  let testUserId = "";
  let testPaymentId = "";

  beforeAll(async () => {
    const user = await db.user.findFirst();
    testUserId = user!.id;

    const inv = await db.invoice.create({
      data: {
        invoiceNumber: `INV-TEST-${Date.now()}`,
        userId: testUserId,
        purpose: "VERIFICATION_FEE",
        subtotalPaisa: Money.fromRupees(5000).paisa,
        taxPaisa: Money.fromRupees(800).paisa,
        totalPaisa: Money.fromRupees(5800).paisa,
        feeBreakdownJson: "{}",
      },
    });
    const pay = await db.payment.create({
      data: {
        invoiceId: inv.id,
        idempotencyKey: `TEST-IDEMP-${Date.now()}`,
        gateway: "SANDBOX_CARD",
        status: "INITIATED",
      },
    });
    testPaymentId = pay.id;
  });

  it("processes HMAC-signed webhook idempotently on duplicate callback (TC-009)", async () => {
    const gw = getAdapters().paymentGateway;
    const rawBody = JSON.stringify({
      paymentId: testPaymentId,
      gatewayRef: "SBX-TEST-REF-1",
      status: "CAPTURED",
      amountPaisa: "580000",
    });
    const sig = gw.signWebhookPayload(rawBody);

    await expect(processPaymentWebhook(rawBody, "invalid-sig")).rejects.toThrow();

    const first = await processPaymentWebhook(rawBody, sig);
    expect(first.alreadyProcessed).toBe(false);
    expect(first.status).toBe("CAPTURED");

    const second = await processPaymentWebhook(rawBody, sig);
    expect(second.alreadyProcessed).toBe(true);
    expect(second.receiptNumber).toBe(first.receiptNumber);
  });

  it("rejects refunds exceeding captured amount and enforces dual approval (TC-017)", async () => {
    await expect(
      requestOrApproveRefund(financeOfficerA, {
        paymentId: testPaymentId,
        amountRupees: 999999,
        reason: "Excessive amount",
      }),
    ).rejects.toThrow(/exceeds/);

    const req = await requestOrApproveRefund(financeOfficerA, {
      paymentId: testPaymentId,
      amountRupees: 2000,
      reason: "Partial refund",
    });
    expect(req.status).toBe("PENDING_DUAL_APPROVAL");

    // Same officer cannot approve own refund request
    await expect(
      requestOrApproveRefund(financeOfficerA, {
        paymentId: testPaymentId,
        amountRupees: 2000,
        reason: "Self approve attempt",
        approvalRequestId: req.approvalRequestId,
      }),
    ).rejects.toThrow(/different officer/);

    // Second officer approves
    const approved = await requestOrApproveRefund(financeOfficerB, {
      paymentId: testPaymentId,
      amountRupees: 2000,
      reason: "Approved by second officer",
      approvalRequestId: req.approvalRequestId,
    });
    expect(approved.status).toBe("APPROVED");
  });
});
