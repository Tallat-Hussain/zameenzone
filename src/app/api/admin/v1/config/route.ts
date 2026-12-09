import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { Money } from "@/lib/money";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("admin:config_manage", {}, { requireStepUp: true });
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

    if (body.kind === "COUPON") {
      const coupon = await db.coupon.upsert({
        where: { code: String(body.code).toUpperCase().trim() },
        create: {
          code: String(body.code).toUpperCase().trim(),
          discountPct: Math.min(90, Math.max(1, Number(body.discountPct))),
          maxUses: Math.max(1, Number(body.maxUses ?? 100)),
          active: Boolean(body.active ?? true),
        },
        update: {
          discountPct: Math.min(90, Math.max(1, Number(body.discountPct))),
          maxUses: Math.max(1, Number(body.maxUses ?? 100)),
          active: Boolean(body.active ?? true),
        },
      });
      await writeAuditLog({
        actorId: user.id,
        action: "COUPON_UPSERTED",
        resourceType: "Coupon",
        resourceId: coupon.id,
        payload: { code: coupon.code, discountPct: coupon.discountPct },
      });
      return ok(coupon);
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
