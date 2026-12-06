import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const items = await db.savedSearch.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });
    return ok(items);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const saved = await db.savedSearch.create({
      data: {
        userId: user.id,
        name: String(body.name || "Saved Search").slice(0, 100),
        criteriaJson: JSON.stringify(body.criteria ?? {}),
        notifyEmail: body.notifyEmail ?? true,
        notifyInApp: body.notifyInApp ?? true,
      },
    });
    return ok(saved, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
