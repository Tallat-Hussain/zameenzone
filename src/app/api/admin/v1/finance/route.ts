import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { Money } from "@/lib/money";
import { writeAuditLog } from "@/lib/audit";

const VerifyBankPaymentSchema = z.object({
  paymentId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(300).optional(),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    // SRS §30: Finance only (Super Admin denied)
    await requireAdminCan("finance:report_read");

    const [invoices, pendingRefundApprovals] = await Promise.all([
      db.invoice.findMany({
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          payments: { include: { refunds: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.approvalRequest.findMany({
        where: { actionType: "REFUND_PAYMENT", status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    return ok({
      invoices: invoices.map((inv) => ({
        ...inv,
        subtotalRupees: Money.fromPaisa(inv.subtotalPaisa).toWholeRupees(),
        taxRupees: Money.fromPaisa(inv.taxPaisa).toWholeRupees(),
        discountRupees: Money.fromPaisa(inv.discountPaisa).toWholeRupees(),
        totalRupees: Money.fromPaisa(inv.totalPaisa).toWholeRupees(),
        payments: inv.payments.map((p) => ({
          ...p,
          capturedRupees: Money.fromPaisa(p.capturedPaisa).toWholeRupees(),
          refundedRupees: Money.fromPaisa(p.refundedPaisa).toWholeRupees(),
        })),
      })),
      pendingRefundApprovals,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("finance:refund", {}, { requireStepUp: true });
    const body = await request.json();
    const input = VerifyBankPaymentSchema.parse(body);

    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${input.paymentId} FOR UPDATE`;
      const payment = await tx.payment.findUnique({
        where: { id: input.paymentId },
        include: { invoice: true },
      });
      if (!payment || payment.status !== "PENDING_VERIFICATION") {
        throw new AppError("INVALID_PAYMENT", "Payment is not awaiting manual verification", 400);
      }

      if (input.decision === "REJECT") {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "FAILED",
            verifiedById: user.id,
            verifiedAt: new Date(),
            rejectionReason: input.reason ?? "Receipt verification rejected",
          },
        });
        await tx.invoice.update({ where: { id: payment.invoiceId }, data: { status: "FAILED" } });
        return { paymentId: payment.id, status: "FAILED" };
      }

      const receiptNumber = `RCPT-BNK-${Date.now().toString(36).toUpperCase()}`;
      const capturedPaisa = payment.invoice.totalPaisa;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "CAPTURED",
          capturedPaisa,
          webhookProcessed: true,
          receiptNumber,
          verifiedById: user.id,
          verifiedAt: new Date(),
        },
      });
      await tx.invoice.update({ where: { id: payment.invoiceId }, data: { status: "PAID" } });

      const inv = payment.invoice;
      if (inv.purpose === "SUBSCRIPTION" && inv.referenceId) {
        const plan = await tx.packagePlan.findUnique({ where: { id: inv.referenceId } });
        if (plan) {
          await tx.subscription.create({
            data: {
              userId: inv.userId,
              organizationId: inv.organizationId,
              planId: plan.id,
              status: "ACTIVE",
              creditsLeft: plan.promoCredits,
              endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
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
          title: `Bank Payment Verified (${receiptNumber})`,
          body: `Your bank transfer for ${inv.invoiceNumber} has been verified and activated.`,
        },
      });

      return { paymentId: payment.id, status: "CAPTURED", receiptNumber };
    });

    await writeAuditLog({
      actorId: user.id,
      action: input.decision === "APPROVE" ? "MANUAL_PAYMENT_VERIFIED" : "MANUAL_PAYMENT_REJECTED",
      resourceType: "Payment",
      resourceId: input.paymentId,
      payload: result,
    });

    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
