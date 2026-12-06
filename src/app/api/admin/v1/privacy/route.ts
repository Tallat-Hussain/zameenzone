import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import {
  createLegalHold,
  listPrivacyGovernance,
  releaseLegalHold,
} from "@/modules/admin/service";

const HoldSchema = z.object({
  action: z.enum(["CREATE_HOLD", "RELEASE_HOLD"]),
  targetType: z.enum(["USER", "LISTING", "PAYMENT", "VERIFICATION"]).optional(),
  targetId: z.string().optional(),
  reason: z.string().trim().min(3).max(300).optional(),
  holdId: z.string().optional(),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAdminCan("privacy:legal_hold");
    const data = await listPrivacyGovernance(user);
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("privacy:legal_hold", {}, { requireStepUp: true });
    const body = await request.json();
    const input = HoldSchema.parse(body);

    if (input.action === "RELEASE_HOLD" && input.holdId) {
      const released = await releaseLegalHold(user, input.holdId);
      return ok(released);
    }

    const hold = await createLegalHold(user, {
      targetType: input.targetType ?? "USER",
      targetId: input.targetId ?? "",
      reason: input.reason ?? "Compliance hold",
    });
    return ok(hold, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
