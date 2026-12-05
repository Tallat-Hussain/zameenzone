import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { getEnv } from "@/lib/env";

export async function GET(request: NextRequest) {
  try {
    if (getEnv().NODE_ENV === "production") {
      return fail("FORBIDDEN", "Dev outbox is disabled in production", 403);
    }
    const recipient = request.nextUrl.searchParams.get("recipient");
    const messages = await db.outboxMessage.findMany({
      where: recipient ? { recipient: { contains: recipient } } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return ok(messages);
  } catch (err) {
    return handleApiError(err);
  }
}
