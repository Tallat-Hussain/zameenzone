import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { resolveApprovalRequest } from "@/modules/admin/service";
import { requestOrApproveRefund } from "@/modules/billing/service";
import { decideVerificationCase } from "@/modules/verification/service";

const ResolveSchema = z.object({
  approvalRequestId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(300).optional(),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAdminAuth();
    const isFinance = user.roles.some((r) => r.role === "FINANCE");
    const approvals = await db.approvalRequest.findMany({
      where: {
        status: "PENDING",
        ...(isFinance ? {} : { actionType: { not: "REFUND_PAYMENT" } }),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return ok(approvals);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminAuth({ requireStepUp: true });
    const body = await request.json();
    const input = ResolveSchema.parse(body);

    const existing = await db.approvalRequest.findUnique({ where: { id: input.approvalRequestId } });
    if (existing && input.decision === "APPROVE" && existing.actionType === "REFUND_PAYMENT") {
      const p = JSON.parse(existing.payloadJson) as { amountRupees: number; reason: string };
      const res = await requestOrApproveRefund(user, {
        paymentId: existing.targetId,
        amountRupees: p.amountRupees,
        reason: input.reason ?? p.reason,
        approvalRequestId: existing.id,
      });
      return ok(res);
    }

    if (existing && input.decision === "APPROVE" && existing.actionType === "REVOKE_BADGE") {
      const p = JSON.parse(existing.payloadJson) as { notes: string };
      const res = await decideVerificationCase(user, existing.targetId, {
        decision: "REVOKE",
        notes: input.reason ?? p.notes,
        approvalRequestId: existing.id,
      });
      return ok(res);
    }

    const res = await resolveApprovalRequest(user, input.approvalRequestId, input.decision, input.reason);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
