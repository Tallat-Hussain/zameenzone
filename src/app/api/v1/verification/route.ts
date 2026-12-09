import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { db } from "@/lib/db";
import {
  appealVerificationCase,
  submitVerificationCase,
  SubmitVerificationSchema,
} from "@/modules/verification/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const isOfficer = can(user, "verification:review");

    const cases = await db.verificationRequest.findMany({
      where: isOfficer ? undefined : { requesterId: user.id },
      include: {
        requester: { select: { id: true, fullName: true, email: true, cnicMasked: true } },
        listing: { select: { id: true, listingCode: true, title: true } },
        evidences: { select: { id: true, docType: true, storageKey: true, ocrSummary: true, createdAt: true } },
        decisions: { orderBy: { createdAt: "desc" } },
        badges: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 60,
    });
    return ok(cases);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    if (body?.action === "APPEAL" && body.requestId) {
      const appealed = await appealVerificationCase(user.id, String(body.requestId), String(body.appealReason || "Appeal submitted"));
      return ok(appealed);
    }
    const input = SubmitVerificationSchema.parse(body);
    const created = await submitVerificationCase(user, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
