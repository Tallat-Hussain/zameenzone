import { NextRequest, NextResponse } from "next/server";
import { getAdapters } from "@/adapters/registry";
import { requireAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { db } from "@/lib/db";
import { handleApiError, AppError } from "@/lib/api-response";

/**
 * Access-checked route for private verification & ownership documents (BR-013, SEC-020).
 * Super-admins do not automatically bypass ownership/assignment checks (SRS §30).
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  try {
    const { user } = await requireAuth();
    const { key } = await context.params;
    const storageKey = `private/${key}`;

    const evidence = await db.verificationEvidence.findFirst({
      where: { storageKey },
      include: { request: true },
    });

    if (!evidence) {
      throw new AppError("NOT_FOUND", "Document not found", 404);
    }

    const allowed = can(user, "document:read_private", {
      requesterId: evidence.request.requesterId,
      organizationId: evidence.request.organizationId,
      assignedOfficerId: evidence.request.assignedOfficerId,
    });

    if (!allowed) {
      throw new AppError("FORBIDDEN", "Not authorized to download this private document", 403);
    }

    const buffer = await getAdapters().fileStorage.read(storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": evidence.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${key}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
