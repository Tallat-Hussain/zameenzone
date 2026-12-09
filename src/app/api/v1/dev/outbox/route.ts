import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ok, handleApiError } from "@/lib/api-response";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const env = getEnv();
    if (env.NODE_ENV !== "development" || !env.ENABLE_DEV_OUTBOX) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Not found" } },
        { status: 404 },
      );
    }
    const recipient = request.nextUrl.searchParams.get("recipient");
    const messages = await db.outboxMessage.findMany({
      where: recipient ? { recipient: { contains: recipient, mode: "insensitive" } } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return ok(messages);
  } catch (err) {
    return handleApiError(err);
  }
}
