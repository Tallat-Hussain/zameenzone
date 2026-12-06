import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { listPublishedCms, rollbackCmsRevision, saveCmsContent, UpsertCmsSchema } from "@/modules/cms/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const type = request.nextUrl.searchParams.get("type") ?? undefined;
    const items = await listPublishedCms(type);
    return ok(items);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    if (body?.action === "ROLLBACK") {
      const rolled = await rollbackCmsRevision(user, String(body.contentId), String(body.revisionId));
      return ok(rolled);
    }
    const input = UpsertCmsSchema.parse(body);
    const saved = await saveCmsContent(user, input);
    return ok(saved, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
