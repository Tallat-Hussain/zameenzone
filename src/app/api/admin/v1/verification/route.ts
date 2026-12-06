import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdminCan("verification:review");
    const cases = await db.verificationRequest.findMany({
      include: {
        requester: { select: { id: true, fullName: true, email: true, cnicMasked: true } },
        listing: { select: { id: true, listingCode: true, title: true } },
        evidences: { select: { id: true, docType: true, storageKey: true, mimeType: true, ocrSummary: true, createdAt: true } },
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
    await requireAdminCan("verification:review");
    const body = await request.json();
    if (!body?.requestId) {
      throw new AppError("VALIDATION_ERROR", "requestId is required", 400);
    }
    return ok({ acknowledged: true });
  } catch (err) {
    return handleApiError(err);
  }
}
