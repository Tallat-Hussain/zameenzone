import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { writeAuditLog } from "@/lib/audit";

export const CreateTicketSchema = z.object({
  category: z.enum(["GENERAL", "LISTING", "VERIFICATION", "PAYMENT", "DISPUTE", "PRIVACY"]).default("GENERAL"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  subject: z.string().trim().min(5).max(160),
  message: z.string().trim().min(10).max(2000),
});

const SLA_HOURS: Record<string, number> = {
  URGENT: 4,
  HIGH: 12,
  MEDIUM: 24,
  LOW: 72,
};

export async function createSupportTicket(userId: string, input: z.infer<typeof CreateTicketSchema>) {
  const count = await db.supportTicket.count();
  const ticketCode = `SUP-${new Date().getFullYear()}-${String(count + 1).padStart(5, "0")}`;
  const slaDueAt = new Date(Date.now() + (SLA_HOURS[input.priority] ?? 24) * 60 * 60 * 1000);

  const supportOfficer = await db.userRole.findFirst({
    where: { role: "SUPPORT", isActive: true },
    select: { userId: true },
  });

  const ticket = await db.supportTicket.create({
    data: {
      ticketCode,
      requesterId: userId,
      assigneeId: supportOfficer?.userId ?? null,
      category: input.category,
      priority: input.priority,
      status: "OPEN",
      subject: input.subject,
      slaDueAt,
      messages: {
        create: {
          senderId: userId,
          body: input.message,
        },
      },
    },
    include: { messages: true },
  });

  await writeAuditLog({
    actorId: userId,
    action: "SUPPORT_TICKET_CREATED",
    resourceType: "SupportTicket",
    resourceId: ticket.id,
    payload: { ticketCode, category: input.category, priority: input.priority },
  });

  return ticket;
}

export async function updateSupportTicket(
  user: AuthContextUser,
  ticketId: string,
  input: {
    status?: "IN_PROGRESS" | "ESCALATED" | "RESOLVED" | "CLOSED" | "REOPENED";
    replyBody?: string;
    rating?: number;
  },
) {
  const ticket = await db.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new AppError("NOT_FOUND", "Ticket not found", 404);

  const isStaff = can(user, "support:manage");
  if (!isStaff && ticket.requesterId !== user.id) {
    throw new AppError("FORBIDDEN", "Not authorized to access this ticket", 403);
  }

  return db.$transaction(async (tx) => {
    if (input.replyBody) {
      await tx.ticketMessage.create({
        data: {
          ticketId: ticket.id,
          senderId: user.id,
          body: input.replyBody,
        },
      });
    }
    return tx.supportTicket.update({
      where: { id: ticket.id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.rating ? { rating: input.rating } : {}),
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
  });
}
