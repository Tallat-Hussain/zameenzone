import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { Money } from "@/lib/money";
import { initiateCheckout, InitiatePaymentSchema } from "@/modules/billing/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireCan("finance:payment_init");
    const isFinance = user.roles.some((r) => r.role === "FINANCE");

    const invoices = await db.invoice.findMany({
      where: isFinance ? undefined : { userId: user.id },
      include: { payments: { include: { refunds: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return ok(
      invoices.map((inv) => ({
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
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("finance:payment_init");
    const body = await request.json();
    const input = InitiatePaymentSchema.parse(body);
    const result = await initiateCheckout(user, input);
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
