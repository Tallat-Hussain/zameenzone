import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { requestOrApproveRefund } from "@/modules/billing/service";

const RefundSchema = z.object({
  paymentId: z.string().min(1),
  amountRupees: z.number().positive(),
  reason: z.string().trim().min(3).max(300),
  approvalRequestId: z.string().optional(),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("finance:refund", {}, { requireStepUp: true });
    const body = await request.json();
    const input = RefundSchema.parse(body);
    const result = await requestOrApproveRefund(user, input);
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
