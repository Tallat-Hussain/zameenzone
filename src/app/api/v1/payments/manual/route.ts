import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const ManualBankPaymentSchema = z.object({
  paymentId: z.string().min(1),
  bankReference: z.string().trim().min(4, "Bank transfer reference is required").max(120),
  receiptStorageKey: z.string().trim().min(4).max(300),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = ManualBankPaymentSchema.parse(body);

    const payment = await db.payment.findUnique({
      where: { id: input.paymentId },
      include: { invoice: true },
    });
    if (!payment || payment.invoice.userId !== user.id) {
      throw new AppError("FORBIDDEN", "Payment not found for your account", 403);
    }
    if (!["INITIATED", "FAILED"].includes(payment.status)) {
      throw new AppError("INVALID_STATE", `Payment is already ${payment.status}`, 409);
    }

    const updated = await db.payment.update({
      where: { id: payment.id },
      data: {
        gateway: "MANUAL_BANK_TRANSFER",
        bankReference: input.bankReference,
        receiptStorageKey: input.receiptStorageKey,
        status: "PENDING_VERIFICATION",
        rejectionReason: null,
      },
    });

    await writeAuditLog({
      actorId: user.id,
      action: "MANUAL_BANK_TRANSFER_SUBMITTED",
      resourceType: "Payment",
      resourceId: updated.id,
      payload: { bankReference: input.bankReference },
    });

    return ok({
      paymentId: updated.id,
      status: updated.status,
      bankReference: updated.bankReference,
      message: "Bank transfer receipt submitted. A Finance officer will verify and activate your order.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
