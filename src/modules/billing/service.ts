import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { Money } from "@/lib/money";
import { writeAuditLog } from "@/lib/audit";
import { getAdapters } from "@/adapters/registry";
import { generateOpaqueToken } from "@/lib/crypto";

export const InitiatePaymentSchema = z.object({
  purpose: z.enum(["SUBSCRIPTION", "PROMOTION", "VERIFICATION_FEE"]),
  referenceId: z.string().min(1), // planId, listingId, or verificationRequestId
  tier: z.enum(["FEATURED", "SUPER_HOT", "PREMIUM"]).optional(),
  gateway: z.enum(["SANDBOX_CARD", "JAZZCASH_MOCK", "EASYPAISA_MOCK", "RAAST_MOCK"]).default("SANDBOX_CARD"),
  couponCode: z.string().trim().optional(),
  organizationId: z.string().optional(),
});

export const WebhookCallbackSchema = z.object({
  paymentId: z.string().min(1),
  gatewayRef: z.string().min(1),
  status: z.enum(["CAPTURED", "FAILED"]),
  amountPaisa: z.string().or(z.number()),
});

const PROMO_PRICES_RUPEES: Record<string, number> = {
  FEATURED: 3500,
  SUPER_HOT: 8500,
  PREMIUM: 15000,
};

async function getTaxRatePct(): Promise<number> {
  const cfg = await db.systemConfig.findUnique({ where: { key: "billing_tax_pct" } });
  if (cfg) {
    try {
      const parsed = JSON.parse(cfg.valueJson) as { pct?: number };
      if (typeof parsed.pct === "number") return parsed.pct;
    } catch {
      // default below
    }
  }
  return 16; // Illustrative GST/sales tax configurable via Admin
}

/**
 * Initiates checkout with explicit pre-payment fee disclosure (BR-025) and unique invoice (FR-PAY-004).
 */
export async function initiateCheckout(user: AuthContextUser, input: z.infer<typeof InitiatePaymentSchema>) {
  let subtotalPaisa = 0n;
  let description = "";

  if (input.purpose === "SUBSCRIPTION") {
    const plan = await db.packagePlan.findUnique({ where: { id: input.referenceId } });
    if (!plan || !plan.active) throw new AppError("NOT_FOUND", "Package plan not found", 404);
    subtotalPaisa = plan.monthlyPaisa;
    description = `${plan.name} Monthly Subscription`;
  } else if (input.purpose === "PROMOTION") {
    const tier = input.tier ?? "FEATURED";
    const listing = await db.listing.findUnique({ where: { id: input.referenceId } });
    if (!listing) throw new AppError("NOT_FOUND", "Listing not found", 404);
    subtotalPaisa = Money.fromRupees(PROMO_PRICES_RUPEES[tier] ?? 3500).paisa;
    description = `${tier} Listing Promotion (${listing.listingCode})`;
  } else {
    subtotalPaisa = Money.fromRupees(5000).paisa;
    description = "Physical / Document Verification Fee";
  }

  let discountPaisa = 0n;
  let couponIdToRedeem: { id: string; maxUses: number } | null = null;
  if (input.couponCode) {
    const now = new Date();
    const coupon = await db.coupon.findUnique({ where: { code: input.couponCode.toUpperCase() } });
    if (
      coupon &&
      coupon.active &&
      (!coupon.expiresAt || coupon.expiresAt > now) &&
      coupon.usedCount < coupon.maxUses
    ) {
      discountPaisa = Money.fromPaisa(subtotalPaisa).multiplyPercent(coupon.discountPct).paisa;
      couponIdToRedeem = { id: coupon.id, maxUses: coupon.maxUses };
    }
  }

  const taxablePaisa = subtotalPaisa - discountPaisa;
  const taxPct = await getTaxRatePct();
  const taxPaisa = Money.fromPaisa(taxablePaisa).multiplyPercent(taxPct).paisa;
  const totalPaisa = taxablePaisa + taxPaisa;

  const invoiceNumber = `INV-${new Date().getFullYear()}-${generateOpaqueToken(4).toUpperCase()}`;
  const idempotencyKey = `IDEMP-${user.id}-${Date.now()}-${generateOpaqueToken(4)}`;

  const feeBreakdown = {
    description,
    subtotalRupees: Money.fromPaisa(subtotalPaisa).toWholeRupees(),
    discountRupees: Money.fromPaisa(discountPaisa).toWholeRupees(),
    taxPct,
    taxRupees: Money.fromPaisa(taxPaisa).toWholeRupees(),
    totalRupees: Money.fromPaisa(totalPaisa).toWholeRupees(),
    disclosedBeforePayment: true,
  };

  const { invoice, payment } = await db.$transaction(async (tx) => {
    if (couponIdToRedeem) {
      const redeemed = await tx.coupon.updateMany({
        where: { id: couponIdToRedeem.id, active: true, usedCount: { lt: couponIdToRedeem.maxUses } },
        data: { usedCount: { increment: 1 } },
      });
      if (redeemed.count === 0) {
        throw new AppError("COUPON_UNAVAILABLE", "Coupon is no longer available", 409);
      }
    }
    const inv = await tx.invoice.create({
      data: {
        invoiceNumber,
        userId: user.id,
        organizationId: input.organizationId ?? null,
        purpose: input.purpose,
        referenceId: input.tier ? `${input.referenceId}:${input.tier}` : input.referenceId,
        subtotalPaisa,
        discountPaisa,
        taxPaisa,
        totalPaisa,
        feeBreakdownJson: JSON.stringify(feeBreakdown),
        status: "UNPAID",
      },
    });
    const pay = await tx.payment.create({
      data: {
        invoiceId: inv.id,
        idempotencyKey,
        gateway: input.gateway,
        status: "INITIATED",
      },
    });
    return { invoice: inv, payment: pay };
  });

  const gw = await getAdapters().paymentGateway.initiatePayment({
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    amountPaisa: totalPaisa,
    gateway: input.gateway,
    returnUrl: `/portal/agent?tab=billing`,
  });

  await db.payment.update({
    where: { id: payment.id },
    data: { gatewayRef: gw.gatewayRef },
  });

  await writeAuditLog({
    actorId: user.id,
    action: "PAYMENT_INITIATED",
    resourceType: "Payment",
    resourceId: payment.id,
    payload: { invoiceNumber, totalRupees: feeBreakdown.totalRupees, gateway: input.gateway },
  });

  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    paymentId: payment.id,
    gatewayRef: gw.gatewayRef,
    checkoutUrl: gw.checkoutUrl,
    feeBreakdown,
  };
}

/**
 * Processes HMAC-signed payment webhook callback idempotently (FR-PAY-006/007, TC-009, SEC-039).
 */
export async function processPaymentWebhook(rawBody: string, signature: string) {
  const gateway = getAdapters().paymentGateway;
  if (!gateway.verifyWebhookSignature(rawBody, signature)) {
    throw new AppError("INVALID_WEBHOOK_SIGNATURE", "Webhook HMAC signature invalid", 401);
  }

  const payload = WebhookCallbackSchema.parse(JSON.parse(rawBody));

  const txResult = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payload.paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUnique({
      where: { id: payload.paymentId },
      include: { invoice: true },
    });
    if (!payment) throw new AppError("NOT_FOUND", "Payment not found", 404);

    // Idempotency guard: duplicate callback is acknowledged without double-crediting (TC-009)
    if (payment.webhookProcessed) {
      return {
        alreadyProcessed: true,
        paymentId: payment.id,
        status: payment.status,
        receiptNumber: payment.receiptNumber,
        auditMeta: null as null | { userId: string; invoiceNumber: string; receiptNumber: string; capturedPaisa: string },
      };
    }

    if (payload.status === "FAILED") {
      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", webhookProcessed: true, gatewayRef: payload.gatewayRef },
      });
      await tx.invoice.update({ where: { id: payment.invoiceId }, data: { status: "FAILED" } });
      await tx.notification.create({
        data: {
          userId: payment.invoice.userId,
          type: "BILLING",
          title: `Payment failed (${payment.invoice.invoiceNumber})`,
          body: "Your payment could not be captured. Please retry.",
        },
      });
      return { alreadyProcessed: false, paymentId: updated.id, status: updated.status, receiptNumber: null, auditMeta: null };
    }

    const receiptNumber = `RCPT-${Date.now().toString(36).toUpperCase()}`;
    const capturedPaisa = payment.invoice.totalPaisa;

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "CAPTURED",
        capturedPaisa,
        gatewayRef: payload.gatewayRef,
        webhookProcessed: true,
        receiptNumber,
      },
    });
    await tx.invoice.update({ where: { id: payment.invoiceId }, data: { status: "PAID" } });

    // Grant entitlement atomically inside the same transaction
    const inv = payment.invoice;
    if (inv.purpose === "SUBSCRIPTION" && inv.referenceId) {
      const plan = await tx.packagePlan.findUnique({ where: { id: inv.referenceId } });
      if (plan) {
        const endsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        await tx.subscription.create({
          data: {
            userId: inv.userId,
            organizationId: inv.organizationId,
            planId: plan.id,
            status: "ACTIVE",
            creditsLeft: plan.promoCredits,
            endsAt,
          },
        });
      }
    } else if (inv.purpose === "PROMOTION" && inv.referenceId) {
      const [listingId, tier = "FEATURED"] = inv.referenceId.split(":");
      if (listingId) {
        await tx.listing.update({
          where: { id: listingId },
          data: { isSponsored: true, sponsoredTier: tier },
        });
        await tx.promotionCampaign.create({
          data: {
            listingId,
            tier,
            startsAt: new Date(),
            endsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            status: "ACTIVE",
            invoiceId: inv.id,
          },
        });
      }
    }

    await tx.notification.create({
      data: {
        userId: inv.userId,
        type: "BILLING",
        title: `Receipt ${receiptNumber}`,
        body: `Payment confirmed for invoice ${inv.invoiceNumber}.`,
      },
    });

    return {
      alreadyProcessed: false,
      paymentId: payment.id,
      status: "CAPTURED",
      receiptNumber,
      auditMeta: {
        userId: inv.userId,
        invoiceNumber: inv.invoiceNumber,
        receiptNumber,
        capturedPaisa: capturedPaisa.toString(),
      },
    };
  });

  if (txResult.auditMeta) {
    await writeAuditLog({
      actorId: txResult.auditMeta.userId,
      action: "PAYMENT_CAPTURED",
      resourceType: "Payment",
      resourceId: txResult.paymentId,
      payload: {
        invoiceNumber: txResult.auditMeta.invoiceNumber,
        receiptNumber: txResult.auditMeta.receiptNumber,
        capturedPaisa: txResult.auditMeta.capturedPaisa,
      },
    });
  }

  return {
    alreadyProcessed: txResult.alreadyProcessed,
    paymentId: txResult.paymentId,
    status: txResult.status,
    receiptNumber: txResult.receiptNumber,
  };
}

/**
 * Initiates or executes a capped refund. Requires FINANCE role and dual approval (TC-017, FR-PAY-008/018).
 */
export async function requestOrApproveRefund(
  actor: AuthContextUser,
  params: { paymentId: string; amountRupees: number; reason: string; approvalRequestId?: string },
) {
  if (!can(actor, "finance:refund")) {
    throw new AppError("FORBIDDEN", "Only Finance officers can initiate or approve refunds", 403);
  }

  const payment = await db.payment.findUnique({
    where: { id: params.paymentId },
    include: { invoice: true },
  });
  if (!payment || payment.status !== "CAPTURED" && payment.status !== "REFUNDED") {
    throw new AppError("INVALID_PAYMENT", "Payment is not eligible for refund", 400);
  }

  const amountPaisa = Money.fromRupees(params.amountRupees).paisa;
  if (amountPaisa <= 0n) {
    throw new AppError("INVALID_REFUND_AMOUNT", "Refund amount must be positive", 400);
  }

  // TC-017: Refund can NEVER exceed remaining captured amount
  const remainingPaisa = payment.capturedPaisa - payment.refundedPaisa;
  if (amountPaisa > remainingPaisa) {
    throw new AppError(
      "REFUND_EXCEEDS_CAPTURED",
      `Refund of PKR ${params.amountRupees} exceeds remaining captured balance of PKR ${Money.fromPaisa(remainingPaisa).toWholeRupees()}`,
      400,
    );
  }

  // Dual approval step 1: create pending request
  if (!params.approvalRequestId) {
    const req = await db.approvalRequest.create({
      data: {
        actionType: "REFUND_PAYMENT",
        targetType: "Payment",
        targetId: payment.id,
        payloadJson: JSON.stringify({ amountRupees: params.amountRupees, reason: params.reason }),
        requesterId: actor.id,
        status: "PENDING",
      },
    });
    await writeAuditLog({
      actorId: actor.id,
      action: "REFUND_DUAL_APPROVAL_REQUESTED",
      resourceType: "ApprovalRequest",
      resourceId: req.id,
      payload: { paymentId: payment.id, amountRupees: params.amountRupees },
    });
    return { status: "PENDING_DUAL_APPROVAL", approvalRequestId: req.id };
  }

  // Dual approval step 2: approve by a DIFFERENT Finance officer
  const approval = await db.approvalRequest.findUnique({ where: { id: params.approvalRequestId } });
  if (!approval || approval.status !== "PENDING") {
    throw new AppError("NOT_FOUND", "Pending approval request not found", 404);
  }
  if (approval.requesterId === actor.id) {
    throw new AppError("DUAL_APPROVAL_REQUIRED", "Refund must be approved by a different officer", 403);
  }

  const refundResult = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${payment.id} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "ApprovalRequest" WHERE id = ${approval.id} FOR UPDATE`;

    const freshApproval = await tx.approvalRequest.findUnique({ where: { id: approval.id } });
    if (!freshApproval || freshApproval.status !== "PENDING") {
      throw new AppError("CONFLICT", "Approval request has already been resolved", 409);
    }

    const freshPayment = await tx.payment.findUnique({ where: { id: payment.id } });
    if (!freshPayment) throw new AppError("NOT_FOUND", "Payment not found", 404);
    const freshRemaining = freshPayment.capturedPaisa - freshPayment.refundedPaisa;
    if (amountPaisa > freshRemaining) {
      throw new AppError("REFUND_EXCEEDS_CAPTURED", "Refund exceeds captured amount", 400);
    }

    const newRefunded = freshPayment.refundedPaisa + amountPaisa;
    const fullyRefunded = newRefunded >= freshPayment.capturedPaisa;

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        refundedPaisa: newRefunded,
        status: fullyRefunded ? "REFUNDED" : "CAPTURED",
      },
    });

    await tx.invoice.update({
      where: { id: freshPayment.invoiceId },
      data: { status: fullyRefunded ? "REFUNDED" : "PARTIAL_REFUND" },
    });

    await tx.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "APPROVED", approverId: actor.id, resolvedAt: new Date() },
    });

    return tx.refund.create({
      data: {
        paymentId: payment.id,
        amountPaisa,
        reason: params.reason,
        status: "APPROVED",
        requestedBy: approval.requesterId,
        approvedBy: actor.id,
      },
    });
  });

  await writeAuditLog({
    actorId: actor.id,
    action: "REFUND_EXECUTED",
    resourceType: "Refund",
    resourceId: refundResult.id,
    payload: { paymentId: payment.id, amountRupees: params.amountRupees },
  });

  return { status: "APPROVED", refundId: refundResult.id };
}
