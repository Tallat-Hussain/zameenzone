import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { MessageSchema, sendMessage } from "@/modules/engagement/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const conversations = await db.conversation.findMany({
      where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
      include: {
        userA: { select: { id: true, fullName: true } },
        userB: { select: { id: true, fullName: true } },
        listing: { select: { id: true, listingCode: true, title: true } },
        messages: { orderBy: { createdAt: "asc" }, take: 50 },
      },
      orderBy: { updatedAt: "desc" },
      take: 30,
    });
    return ok(conversations);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = MessageSchema.parse(body);
    const msg = await sendMessage(user.id, input);
    return ok(msg, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
