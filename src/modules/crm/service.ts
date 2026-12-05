import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { AuthContextUser, can } from "@/lib/authz";
import { assertValidLeadTransition } from "@/lib/state-machines/lead";
import { LEAD_STAGES, LeadStage } from "@/lib/constants";
import { Money } from "@/lib/money";
import { writeAuditLog } from "@/lib/audit";

export const CreateLeadSchema = z.object({
  organizationId: z.string().min(1),
  customerName: z.string().trim().min(2).max(100),
  customerEmail: z.string().trim().email().optional(),
  customerPhone: z.string().trim().max(25).optional(),
  title: z.string().trim().min(3).max(150),
  source: z.string().trim().default("DIRECT"),
  budgetRupees: z.number().positive().optional(),
  assignedToId: z.string().optional(),
  listingId: z.string().optional(),
});

export const TransitionLeadSchema = z.object({
  stage: z.enum(LEAD_STAGES),
  lostReason: z.string().trim().max(250).optional(),
  note: z.string().trim().max(500).optional(),
});

export async function getOrgCrmDashboard(user: AuthContextUser, organizationId: string) {
  if (!can(user, "org:crm_read", { organizationId })) {
    throw new AppError("FORBIDDEN", "Cross-organization CRM access denied", 403);
  }

  const [leads, customers, commissions, followUps] = await Promise.all([
    db.lead.findMany({
      where: { organizationId },
      include: { customer: true, followUps: { where: { doneAt: null } } },
      orderBy: { updatedAt: "desc" },
    }),
    db.crmCustomer.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.commissionRecord.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.followUp.findMany({
      where: { lead: { organizationId }, doneAt: null },
      include: { lead: { select: { id: true, title: true } } },
      orderBy: { dueAt: "asc" },
      take: 20,
    }),
  ]);

  const stageCounts: Record<string, number> = {};
  for (const s of LEAD_STAGES) stageCounts[s] = 0;
  for (const l of leads) stageCounts[l.stage] = (stageCounts[l.stage] ?? 0) + 1;

  return {
    leads: leads.map((l) => ({
      ...l,
      budgetRupees: l.budgetPaisa ? Money.fromPaisa(l.budgetPaisa).toWholeRupees() : null,
    })),
    customers,
    commissions: commissions.map((c) => ({
      ...c,
      dealAmountRupees: Money.fromPaisa(c.dealAmountPaisa).toWholeRupees(),
      commissionRupees: Money.fromPaisa(c.commissionPaisa).toWholeRupees(),
    })),
    followUps,
    pipelineSummary: stageCounts,
  };
}

export async function createCrmLead(user: AuthContextUser, input: z.infer<typeof CreateLeadSchema>) {
  if (!can(user, "org:crm_write", { organizationId: input.organizationId })) {
    throw new AppError("FORBIDDEN", "Cross-organization CRM write denied", 403);
  }

  // Deduplicate customer by email or phone within org (FR-CRM-011)
  let customer = await db.crmCustomer.findFirst({
    where: {
      organizationId: input.organizationId,
      OR: [
        ...(input.customerEmail ? [{ email: input.customerEmail }] : []),
        ...(input.customerPhone ? [{ phone: input.customerPhone }] : []),
      ],
    },
  });

  if (!customer) {
    customer = await db.crmCustomer.create({
      data: {
        organizationId: input.organizationId,
        fullName: input.customerName,
        email: input.customerEmail ?? null,
        phone: input.customerPhone ?? null,
      },
    });
  }

  // Simple rule-based lead scoring (FR-CRM-013, AI-12)
  const score =
    40 +
    (input.customerPhone ? 20 : 0) +
    (input.customerEmail ? 15 : 0) +
    (input.budgetRupees && input.budgetRupees >= 10_000_000 ? 20 : 10);

  const lead = await db.lead.create({
    data: {
      organizationId: input.organizationId,
      customerId: customer.id,
      assignedToId: input.assignedToId ?? user.id,
      listingId: input.listingId ?? null,
      title: input.title,
      source: input.source,
      stage: "NEW",
      score: Math.min(100, score),
      budgetPaisa: input.budgetRupees ? Money.fromRupees(input.budgetRupees).paisa : null,
      activities: {
        create: {
          actorId: user.id,
          type: "NOTE",
          summary: "Lead captured",
        },
      },
    },
  });

  return lead;
}

export async function transitionCrmLead(
  user: AuthContextUser,
  leadId: string,
  input: z.infer<typeof TransitionLeadSchema>,
) {
  const lead = await db.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw new AppError("NOT_FOUND", "Lead not found", 404);

  if (!can(user, "org:crm_write", { organizationId: lead.organizationId })) {
    throw new AppError("FORBIDDEN", "Cross-organization CRM write denied", 403);
  }

  assertValidLeadTransition(lead.stage as LeadStage, input.stage, input.lostReason);

  const updated = await db.$transaction(async (tx) => {
    const l = await tx.lead.update({
      where: { id: lead.id },
      data: {
        stage: input.stage,
        ...(input.lostReason ? { lostReason: input.lostReason } : {}),
      },
    });
    await tx.leadActivity.create({
      data: {
        leadId: lead.id,
        actorId: user.id,
        type: "STAGE_CHANGE",
        summary: `Moved ${lead.stage} -> ${input.stage}${input.note ? `: ${input.note}` : ""}`,
      },
    });
    return l;
  });

  await writeAuditLog({
    actorId: user.id,
    action: "CRM_LEAD_STAGE_CHANGED",
    resourceType: "Lead",
    resourceId: lead.id,
    payload: { from: lead.stage, to: input.stage },
  });

  return updated;
}
