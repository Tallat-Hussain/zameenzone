import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { getAdapters } from "@/adapters/registry";
import { processPaymentWebhook, requestOrApproveRefund } from "@/modules/billing/service";
import { Money } from "@/lib/money";
import { AuthContextUser } from "@/lib/authz";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestUser } from "../helpers/factories";

describe("Billing & Payments (TC-009, TC-017)", () => {
  let financeOfficerA: AuthContextUser;
  let financeOfficerB: AuthContextUser;
  let testUserId = "";
  let testPaymentId = "";

  beforeAll(async () => {
    await resetTestDatabase();
    const customer = await createTestUser({ role: "CUSTOMER" });
    const finA = await createTestUser({ role: "FINANCE", mfaEnabled: true });
    const finB = await createTestUser({ role: "FINANCE", mfaEnabled: true });

    testUserId = customer.user.id;
    financeOfficerA = finA.authUser;
    financeOfficerB = finB.authUser;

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

  it("processes HMAC-signed webhook idempotently on duplicate callback and concurrent replay (TC-009)", async () => {
    const gw = getAdapters().paymentGateway;
    const rawBody = JSON.stringify({
      paymentId: testPaymentId,
      gatewayRef: "SBX-TEST-REF-1",
      status: "CAPTURED",
      amountPaisa: "580000",
    });
    const sig = gw.signWebhookPayload(rawBody);

    await expect(processPaymentWebhook(rawBody, "invalid-sig")).rejects.toThrow();

    const [r1, r2] = await Promise.all([
      processPaymentWebhook(rawBody, sig),
      processPaymentWebhook(rawBody, sig),
    ]);

    const newlyProcessed = [r1, r2].filter((r) => !r.alreadyProcessed);
    const replays = [r1, r2].filter((r) => r.alreadyProcessed);

    expect(newlyProcessed.length).toBe(1);
    expect(replays.length).toBe(1);
    expect(newlyProcessed[0]!.status).toBe("CAPTURED");
    expect(replays[0]!.receiptNumber).toBe(newlyProcessed[0]!.receiptNumber);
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

    await expect(
      requestOrApproveRefund(financeOfficerA, {
        paymentId: testPaymentId,
        amountRupees: 2000,
        reason: "Self approve attempt",
        approvalRequestId: req.approvalRequestId,
      }),
    ).rejects.toThrow(/different officer/);

    const approved = await requestOrApproveRefund(financeOfficerB, {
      paymentId: testPaymentId,
      amountRupees: 2000,
      reason: "Approved by second officer",
      approvalRequestId: req.approvalRequestId,
    });
    expect(approved.status).toBe("APPROVED");
  });
});
