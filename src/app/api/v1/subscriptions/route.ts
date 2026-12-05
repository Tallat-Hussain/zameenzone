import { ok, handleApiError } from "@/lib/api-response";
import { getCurrentSessionUser } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { Money } from "@/lib/money";

export async function GET() {
  try {
    const session = await getCurrentSessionUser();
    const [plans, mySubscriptions] = await Promise.all([
      db.packagePlan.findMany({ where: { active: true }, orderBy: { monthlyPaisa: "asc" } }),
      session
        ? db.subscription.findMany({
            where: { userId: session.user.id },
            include: { plan: true },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    ]);

    return ok({
      plans: plans.map((p) => ({
        ...p,
        monthlyRupees: Money.fromPaisa(p.monthlyPaisa).toWholeRupees(),
      })),
      subscriptions: mySubscriptions,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
