import { NextRequest } from "next/server";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { rollbackCmsRevision, saveCmsContent, UpsertCmsSchema } from "@/modules/cms/service";
import { writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdminCan("cms:manage");
    const items = await db.cmsContent.findMany({
      include: { revisions: { orderBy: { versionNum: "desc" }, take: 10 } },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    return ok(items);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("cms:manage");
    const body = await request.json();

    if (body?.action === "ROLLBACK") {
      const rolled = await rollbackCmsRevision(user, String(body.contentId), String(body.revisionId));
      return ok(rolled);
    }

    if (body?.action === "APPROVE_PUBLISH") {
      const existing = await db.cmsContent.findUnique({ where: { id: String(body.contentId) } });
      if (!existing) throw new AppError("NOT_FOUND", "Content not found", 404);
      const updated = await db.cmsContent.update({
        where: { id: existing.id },
        data: { status: "PUBLISHED", approvedById: user.id },
      });
      await writeAuditLog({
        actorId: user.id,
        action: "CMS_CONTENT_APPROVED",
        resourceType: "CmsContent",
        resourceId: existing.id,
      });
      return ok(updated);
    }

    const input = UpsertCmsSchema.parse(body);
    const saved = await saveCmsContent(user, input);
    return ok(saved, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
