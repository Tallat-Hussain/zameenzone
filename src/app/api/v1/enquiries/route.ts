import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getCurrentSessionUser, requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { createEnquiry, EnquirySchema } from "@/modules/engagement/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const enquiries = await db.enquiry.findMany({
      where: { OR: [{ senderId: user.id }, { listing: { authorId: user.id } }] },
      include: { listing: { select: { id: true, listingCode: true, title: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return ok(enquiries);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSessionUser();
    const body = await request.json();
    const input = EnquirySchema.parse(body);
    const result = await createEnquiry(session?.user.id ?? null, input);
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
