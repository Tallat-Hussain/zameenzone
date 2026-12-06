import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { getCurrentSessionUser, requireCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const FraudReportSchema = z.object({
  listingId: z.string().optional(),
  targetUserId: z.string().optional(),
  category: z.enum(["FAKE_AD", "IMPERSONATION", "SCAM_DEPOSIT", "DUPLICATE_CLAIM", "OTHER"]),
  description: z.string().trim().min(10).max(2000),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireCan("support:manage");
    const reports = await db.fraudReport.findMany({
      include: { listing: { select: { id: true, listingCode: true, title: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return ok(reports);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSessionUser();
    const body = await request.json();
    const input = FraudReportSchema.parse(body);
    const report = await db.fraudReport.create({
      data: {
        reporterId: session?.user.id ?? null,
        listingId: input.listingId ?? null,
        targetUserId: input.targetUserId ?? null,
        category: input.category,
        description: input.description,
      },
    });
    await writeAuditLog({
      actorId: session?.user.id ?? null,
      action: "FRAUD_REPORT_SUBMITTED",
      resourceType: "FraudReport",
      resourceId: report.id,
      payload: { category: input.category, listingId: input.listingId },
    });
    return ok(report, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
