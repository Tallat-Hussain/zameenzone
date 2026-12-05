import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { Money } from "@/lib/money";
import { writeAuditLog } from "@/lib/audit";
import { getAdapters } from "@/adapters/registry";

export const EnquirySchema = z.object({
  listingId: z.string().min(1),
  senderName: z.string().trim().min(2).max(100),
  senderEmail: z.string().trim().email(),
  senderPhone: z.string().trim().max(25).optional(),
  message: z.string().trim().min(5).max(2000),
});

export const MessageSchema = z.object({
  conversationId: z.string().optional(),
  recipientId: z.string().optional(),
  listingId: z.string().optional(),
  subject: z.string().trim().max(160).optional(),
  body: z.string().trim().min(1).max(2000),
});

export const AppointmentSchema = z.object({
  listingId: z.string().min(1),
  scheduledFor: z.string().datetime(),
  mode: z.enum(["IN_PERSON", "VIRTUAL"]).default("IN_PERSON"),
  notes: z.string().trim().max(500).optional(),
});

export const OfferSchema = z.object({
  listingId: z.string().min(1),
  amountRupees: z.number().positive(),
  terms: z.string().trim().max(1000).optional(),
});

export const ReviewSchema = z.object({
  targetType: z.enum(["AGENCY", "DEVELOPER", "SOCIETY"]),
  targetId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(2000),
});

const SPAM_PATTERNS = [/(https?:\/\/[^\s]+){3,}/i, /\b(crypto giveaway|lottery winner|wire transfer urgently)\b/i];

export async function toggleFavorite(userId: string, listingId: string) {
  const existing = await db.favorite.findUnique({
    where: { userId_listingId: { userId, listingId } },
  });
  if (existing) {
    await db.favorite.delete({ where: { id: existing.id } });
    return { favorited: false };
  }
  await db.favorite.create({ data: { userId, listingId } });
  return { favorited: true };
}

export async function createEnquiry(senderId: string | null, input: z.infer<typeof EnquirySchema>) {
  const listing = await db.listing.findUnique({
    where: { id: input.listingId },
    include: { author: { select: { id: true, email: true } }, property: true },
  });
  if (!listing) throw new AppError("NOT_FOUND", "Listing not found", 404);

  const enquiry = await db.$transaction(async (tx) => {
    const enq = await tx.enquiry.create({
      data: {
        listingId: listing.id,
        senderId,
        senderName: input.senderName,
        senderEmail: input.senderEmail,
        senderPhone: input.senderPhone ?? null,
        message: input.message,
        status: "ACKNOWLEDGED",
      },
    });

    await tx.listing.update({
      where: { id: listing.id },
      data: { enquiriesCount: { increment: 1 } },
    });

    await tx.notification.create({
      data: {
        userId: listing.authorId,
        type: "ENQUIRY",
        title: `New enquiry on ${listing.listingCode}`,
        body: `${input.senderName}: ${input.message.slice(0, 120)}`,
        linkUrl: `/dashboard/messages`,
      },
    });

    // If listing belongs to an agency, auto-capture a CRM Lead (FR-CRM-002)
    if (listing.organizationId) {
      const customer = await tx.crmCustomer.create({
        data: {
          organizationId: listing.organizationId,
          fullName: input.senderName,
          email: input.senderEmail,
          phone: input.senderPhone ?? null,
          type: listing.purpose === "RENT" ? "TENANT" : "BUYER",
        },
      });
      await tx.lead.create({
        data: {
          organizationId: listing.organizationId,
          customerId: customer.id,
          assignedToId: listing.authorId,
          listingId: listing.id,
          title: `${input.senderName} — ${listing.title}`,
          source: "PORTAL_ENQUIRY",
          stage: "NEW",
          score: input.senderPhone ? 75 : 55,
          budgetPaisa: listing.pricePaisa,
        },
      });
    }

    // If authenticated sender, also create/append conversation thread
    if (senderId && senderId !== listing.authorId) {
      const conv = await tx.conversation.create({
        data: {
          listingId: listing.id,
          userAId: senderId,
          userBId: listing.authorId,
          subject: `Enquiry: ${listing.title}`,
          messages: {
            create: {
              senderId,
              body: input.message,
            },
          },
        },
      });
      return { enq, conversationId: conv.id };
    }

    return { enq, conversationId: null };
  });

  await getAdapters().emailSender.send({
    to: listing.author.email,
    subject: `ZAMEENZONE Enquiry for ${listing.listingCode}`,
    text: `From: ${input.senderName} (${input.senderEmail})\n\n${input.message}`,
  });

  await getAdapters().emailSender.send({
    to: input.senderEmail,
    subject: `Enquiry Acknowledged — ${listing.listingCode}`,
    text: `Thank you ${input.senderName}, your enquiry for "${listing.title}" has been delivered to the seller/agent.`,
  });

  return enquiry;
}

export async function sendMessage(senderId: string, input: z.infer<typeof MessageSchema>) {
  const flaggedSpam = SPAM_PATTERNS.some((p) => p.test(input.body));

  let conversationId = input.conversationId;
  let recipientId = input.recipientId;

  if (!conversationId) {
    if (!recipientId) throw new AppError("VALIDATION_ERROR", "conversationId or recipientId required", 400);
    if (recipientId === senderId) throw new AppError("INVALID_RECIPIENT", "Cannot message yourself", 400);

    const blocked = await db.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: recipientId, blockedId: senderId },
          { blockerId: senderId, blockedId: recipientId },
        ],
      },
    });
    if (blocked) throw new AppError("USER_BLOCKED", "Messaging blocked between these accounts", 403);

    const existing = await db.conversation.findFirst({
      where: {
        listingId: input.listingId ?? null,
        OR: [
          { userAId: senderId, userBId: recipientId },
          { userAId: recipientId, userBId: senderId },
        ],
      },
    });
    if (existing) {
      conversationId = existing.id;
    } else {
      const conv = await db.conversation.create({
        data: {
          listingId: input.listingId ?? null,
          userAId: senderId,
          userBId: recipientId,
          subject: input.subject ?? "Property Conversation",
        },
      });
      conversationId = conv.id;
    }
  } else {
    const conv = await db.conversation.findUnique({ where: { id: conversationId } });
    if (!conv || (conv.userAId !== senderId && conv.userBId !== senderId)) {
      throw new AppError("FORBIDDEN", "Conversation not accessible", 403);
    }
    recipientId = conv.userAId === senderId ? conv.userBId : conv.userAId;
  }

  const msg = await db.message.create({
    data: {
      conversationId,
      senderId,
      body: input.body,
      flaggedSpam,
    },
  });

  await db.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
  if (recipientId) {
    await db.notification.create({
      data: {
        userId: recipientId,
        type: "MESSAGE",
        title: "New Secure Message",
        body: input.body.slice(0, 120),
        linkUrl: "/dashboard/messages",
      },
    });
  }

  return msg;
}

export async function createAppointment(buyerId: string, input: z.infer<typeof AppointmentSchema>) {
  const listing = await db.listing.findUnique({ where: { id: input.listingId } });
  if (!listing) throw new AppError("NOT_FOUND", "Listing not found", 404);
  if (listing.authorId === buyerId) {
    throw new AppError("INVALID_REQUEST", "Cannot schedule a visit on your own listing", 400);
  }

  const appt = await db.appointment.create({
    data: {
      listingId: listing.id,
      buyerId,
      hostId: listing.authorId,
      mode: input.mode,
      scheduledFor: new Date(input.scheduledFor),
      notes: input.notes ?? null,
    },
  });

  await db.notification.create({
    data: {
      userId: listing.authorId,
      type: "VISIT",
      title: `Visit requested for ${listing.listingCode}`,
      body: `A ${input.mode.toLowerCase()} visit was requested for ${new Date(input.scheduledFor).toLocaleString()}.`,
      linkUrl: "/dashboard/visits",
    },
  });

  return appt;
}

export async function updateAppointmentStatus(
  userId: string,
  appointmentId: string,
  status: "CONFIRMED" | "REJECTED" | "RESCHEDULED" | "COMPLETED" | "CANCELLED",
  options?: { scheduledFor?: string; feedback?: string },
) {
  const appt = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!appt) throw new AppError("NOT_FOUND", "Appointment not found", 404);
  if (appt.hostId !== userId && appt.buyerId !== userId) {
    throw new AppError("FORBIDDEN", "Not authorized to update this visit", 403);
  }
  if ((status === "CONFIRMED" || status === "REJECTED") && appt.hostId !== userId) {
    throw new AppError("FORBIDDEN", "Only the listing host can confirm or reject visits", 403);
  }

  return db.appointment.update({
    where: { id: appointmentId },
    data: {
      status,
      ...(options?.scheduledFor ? { scheduledFor: new Date(options.scheduledFor) } : {}),
      ...(options?.feedback ? { feedback: options.feedback } : {}),
    },
  });
}

export async function submitOffer(buyerId: string, input: z.infer<typeof OfferSchema>) {
  const listing = await db.listing.findUnique({ where: { id: input.listingId } });
  if (!listing) throw new AppError("NOT_FOUND", "Listing not found", 404);
  if (listing.authorId === buyerId) {
    throw new AppError("INVALID_REQUEST", "Cannot submit an offer on your own listing", 400);
  }

  const amountPaisa = Money.fromRupees(input.amountRupees).paisa;
  const offer = await db.propertyOffer.create({
    data: {
      listingId: listing.id,
      buyerId,
      amountPaisa,
      terms: input.terms ?? null,
      isBinding: false, // FR-BUY-008: non-binding
      status: "SUBMITTED",
      history: {
        create: {
          actorId: buyerId,
          action: "SUBMITTED",
          amountPaisa,
          note: input.terms ?? "Initial non-binding offer",
        },
      },
    },
  });

  await db.notification.create({
    data: {
      userId: listing.authorId,
      type: "OFFER",
      title: `Non-binding offer on ${listing.listingCode}`,
      body: `Offer of ${Money.fromPaisa(amountPaisa).formatPakistani("en")} received.`,
      linkUrl: "/dashboard/offers",
    },
  });

  await writeAuditLog({
    actorId: buyerId,
    action: "OFFER_SUBMITTED",
    resourceType: "PropertyOffer",
    resourceId: offer.id,
    payload: { listingId: listing.id, amountRupees: input.amountRupees },
  });

  return offer;
}

export async function respondToOffer(
  actorId: string,
  offerId: string,
  action: "ACCEPTED" | "DECLINED" | "COUNTERED" | "WITHDRAWN",
  counterRupees?: number,
  note?: string,
) {
  const offer = await db.propertyOffer.findUnique({
    where: { id: offerId },
    include: { listing: true },
  });
  if (!offer) throw new AppError("NOT_FOUND", "Offer not found", 404);

  if (action === "WITHDRAWN" && offer.buyerId !== actorId) {
    throw new AppError("FORBIDDEN", "Only buyer can withdraw offer", 403);
  }
  if (action !== "WITHDRAWN" && offer.listing.authorId !== actorId) {
    throw new AppError("FORBIDDEN", "Only listing owner/agent can respond to offer", 403);
  }

  const nextAmount =
    action === "COUNTERED" && counterRupees ? Money.fromRupees(counterRupees).paisa : offer.amountPaisa;

  return db.$transaction(async (tx) => {
    const updated = await tx.propertyOffer.update({
      where: { id: offer.id },
      data: { status: action, amountPaisa: nextAmount },
    });
    await tx.offerHistory.create({
      data: {
        offerId: offer.id,
        actorId,
        action,
        amountPaisa: nextAmount,
        note: note ?? null,
      },
    });
    return updated;
  });
}

export async function submitReview(authorId: string, input: z.infer<typeof ReviewSchema>) {
  // Detect verified interaction (prior enquiry, appointment, or offer with org)
  let verifiedInteraction = false;
  if (input.targetType === "AGENCY") {
    const interactionCount = await db.enquiry.count({
      where: { senderId: authorId, listing: { organizationId: input.targetId } },
    });
    verifiedInteraction = interactionCount > 0;
  }

  // Basic duplicate/spam review check (FR-REV-006)
  const recentSameTarget = await db.review.count({
    where: { authorId, targetType: input.targetType, targetId: input.targetId },
  });
  if (recentSameTarget >= 2) {
    throw new AppError("DUPLICATE_REVIEW", "You have already reviewed this entity", 409);
  }

  const review = await db.review.create({
    data: {
      authorId,
      targetType: input.targetType,
      targetId: input.targetId,
      rating: input.rating,
      title: input.title,
      body: input.body,
      verifiedInteraction,
      status: "PUBLISHED",
    },
  });

  if (input.targetType === "AGENCY" || input.targetType === "DEVELOPER") {
    const stats = await db.review.aggregate({
      where: { targetType: input.targetType, targetId: input.targetId, status: "PUBLISHED" },
      _avg: { rating: true },
      _count: true,
    });
    await db.organization
      .update({
        where: { id: input.targetId },
        data: {
          ratingAvg: Math.round((stats._avg.rating ?? 0) * 10) / 10,
          reviewCount: stats._count,
        },
      })
      .catch(() => {});
  }

  return review;
}
