import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { Money } from "@/lib/money";
import { OfferSchema, respondToOffer, submitOffer } from "@/modules/engagement/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const offers = await db.propertyOffer.findMany({
      where: { OR: [{ buyerId: user.id }, { listing: { authorId: user.id } }] },
      include: {
        listing: { select: { id: true, listingCode: true, title: true } },
        buyer: { select: { id: true, fullName: true } },
        history: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return ok(
      offers.map((o) => ({
        ...o,
        amountRupees: Money.fromPaisa(o.amountPaisa).toWholeRupees(),
        history: o.history.map((h) => ({
          ...h,
          amountRupees: Money.fromPaisa(h.amountPaisa).toWholeRupees(),
        })),
      })),
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = OfferSchema.parse(body);
    const offer = await submitOffer(user.id, input);
    return ok(
      { ...offer, amountRupees: Money.fromPaisa(offer.amountPaisa).toWholeRupees() },
      201,
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const updated = await respondToOffer(
      user.id,
      body.offerId,
      body.action,
      body.counterRupees,
      body.note,
    );
    return ok({ ...updated, amountRupees: Money.fromPaisa(updated.amountPaisa).toWholeRupees() });
  } catch (err) {
    return handleApiError(err);
  }
}
