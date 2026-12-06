import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { ReviewSchema, submitReview } from "@/modules/engagement/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const targetType = request.nextUrl.searchParams.get("targetType") ?? undefined;
    const targetId = request.nextUrl.searchParams.get("targetId") ?? undefined;
    const reviews = await db.review.findMany({
      where: {
        status: "PUBLISHED",
        ...(targetType ? { targetType } : {}),
        ...(targetId ? { targetId } : {}),
      },
      include: { author: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return ok(reviews);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = ReviewSchema.parse(body);
    const created = await submitReview(user.id, input);
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
