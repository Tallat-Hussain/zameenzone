import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { can } from "@/lib/authz";
import { db } from "@/lib/db";
import { createSupportTicket, CreateTicketSchema, updateSupportTicket } from "@/modules/support/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const isStaff = can(user, "support:manage");
    const tickets = await db.supportTicket.findMany({
      where: isStaff ? undefined : { requesterId: user.id },
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return ok(tickets);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = CreateTicketSchema.parse(body);
    const ticket = await createSupportTicket(user.id, input);
    return ok(ticket, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const updated = await updateSupportTicket(user, String(body.ticketId), {
      status: body.status,
      replyBody: body.replyBody,
      rating: body.rating,
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
