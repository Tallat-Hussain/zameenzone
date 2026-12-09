import { NextRequest, NextResponse } from "next/server";
import { getAdapters } from "@/adapters/registry";
import { requireAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { db } from "@/lib/db";
import { handleApiError, AppError, ok } from "@/lib/api-response";

/**
 * Access-checked route for private verification & payment documents (BR-013, SEC-020).
 * Super-admins do not automatically bypass ownership/assignment checks (SRS §30).
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { user } = await requireAuth();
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
        throw new AppError("FORBIDDEN", "Not authorized to download this private document", 403);
      }
      mimeType = evidence.mimeType || mimeType;
    } else {
      const payment = await db.payment.findFirst({
        where: { receiptStorageKey: storageKey },
        include: { invoice: true },
      });
      if (!payment) {
        throw new AppError("NOT_FOUND", "Document not found", 404);
      }
      const isOwner = payment.invoice.userId === user.id;
      const isFinance = can(user, "finance:report_read");
      if (!isOwner && !isFinance) {
        throw new AppError("FORBIDDEN", "Not authorized to download this payment receipt", 403);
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
