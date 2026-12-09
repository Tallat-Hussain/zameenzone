import { NextRequest, NextResponse } from "next/server";
import { getAdapters } from "@/adapters/registry";
import { requireAdminAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { db } from "@/lib/db";
import { handleApiError, AppError, ok } from "@/lib/api-response";

/**
 * Admin-surface private evidence & bank-receipt download (enforces SRS §30: Super Admin cannot bypass).
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { user } = await requireAdminAuth();
    const { key } = await context.params;
    const storageKey = `private/${key}`;

    let mimeType = "application/octet-stream";

    const evidence = await db.verificationEvidence.findFirst({
      where: { storageKey },
      include: { request: true },
    });

    if (evidence) {
      const allowed = can(user, "document:read_private", {
        requesterId: evidence.request.requesterId,
        organizationId: evidence.request.organizationId,
        assignedOfficerId: evidence.request.assignedOfficerId,
      });
      if (!allowed) {
        throw new AppError("FORBIDDEN", "Not authorized to read private verification evidence", 403);
      }
      mimeType = evidence.mimeType || mimeType;
    } else {
      const payment = await db.payment.findFirst({
        where: { receiptStorageKey: storageKey },
      });
      if (!payment) {
        throw new AppError("NOT_FOUND", "Document not found", 404);
      }
      if (!can(user, "finance:report_read")) {
        throw new AppError("FORBIDDEN", "Not authorized to view bank transfer receipt", 403);
      }
    }

    const storage = getAdapters().fileStorage;
    const signedUrl = await storage.getSignedDownloadUrl?.(storageKey, 60);
    if (signedUrl) {
      if (request.nextUrl.searchParams.get("mode") === "url") {
        return ok({ signedUrl, expiresInSeconds: 60 });
      }
      return NextResponse.redirect(signedUrl);
    }

    const buffer = await storage.read(storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename="${key}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
