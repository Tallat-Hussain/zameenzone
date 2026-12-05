import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { Money } from "@/lib/money";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("admin:config_manage");
    const body = await request.json();

    if (body.kind === "FLAG") {
      const flag = await db.featureFlag.upsert({
        where: { key: String(body.key) },
        create: {
          key: String(body.key),
          enabled: Boolean(body.enabled),
          description: String(body.description || "Feature toggle"),
          updatedBy: user.id,
        },
        update: { enabled: Boolean(body.enabled), updatedBy: user.id },
      });
      await writeAuditLog({
        actorId: user.id,
        action: "FEATURE_FLAG_UPDATED",
        resourceType: "FeatureFlag",
        resourceId: flag.key,
        payload: { enabled: flag.enabled },
      });
      return ok(flag);
    }

    if (body.kind === "PACKAGE") {
      const pkg = await db.packagePlan.update({
        where: { id: String(body.id) },
        data: {
          monthlyPaisa: Money.fromRupees(Number(body.monthlyRupees)).paisa,
          listingQuota: Number(body.listingQuota),
          promoCredits: Number(body.promoCredits),
        },
      });
      await writeAuditLog({
        actorId: user.id,
        action: "PACKAGE_UPDATED",
        resourceType: "PackagePlan",
        resourceId: pkg.id,
      });
      return ok({ ...pkg, monthlyRupees: Money.fromPaisa(pkg.monthlyPaisa).toWholeRupees() });
    }

    const cfg = await db.systemConfig.upsert({
      where: { key: String(body.key) },
      create: {
        key: String(body.key),
        valueJson: JSON.stringify(body.value ?? {}),
        category: String(body.category || "GENERAL"),
        updatedBy: user.id,
      },
      update: {
        valueJson: JSON.stringify(body.value ?? {}),
        updatedBy: user.id,
      },
    });
    await writeAuditLog({
      actorId: user.id,
      action: "SYSTEM_CONFIG_UPDATED",
      resourceType: "SystemConfig",
      resourceId: cfg.key,
    });
    return ok(cfg);
  } catch (err) {
    return handleApiError(err);
  }
}
