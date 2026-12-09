import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { AppointmentSchema, createAppointment, updateAppointmentStatus } from "@/modules/engagement/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireAuth();
    const appointments = await db.appointment.findMany({
      where: { OR: [{ buyerId: user.id }, { hostId: user.id }] },
      include: {
        listing: { select: { id: true, listingCode: true, title: true } },
        buyer: { select: { id: true, fullName: true } },
        host: { select: { id: true, fullName: true } },
      },
      orderBy: { scheduledFor: "asc" },
    });
    return ok(appointments);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const input = AppointmentSchema.parse(body);
    const appt = await createAppointment(user.id, input);
    return ok(appt, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    const appt = await updateAppointmentStatus(user.id, body.appointmentId, body.status, {
      scheduledFor: body.scheduledFor,
      feedback: body.feedback,
    });
    return ok(appt);
  } catch (err) {
    return handleApiError(err);
  }
}
