import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { updateSupportTicket } from "@/modules/support/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdminCan("support:manage");
    const tickets = await db.supportTicket.findMany({
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { updatedAt: "desc" },
      take: 80,
    });
    return ok(tickets);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("support:manage");
    const body = await request.json();
    const updated = await updateSupportTicket(user, String(body.ticketId), {
      status: body.status,
      replyBody: body.replyBody,
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
