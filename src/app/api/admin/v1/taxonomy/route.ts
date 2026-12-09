import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminAuth, requireAdminCan } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const LocationSchema = z.object({
  kind: z.literal("LOCATION"),
  parentId: z.string().nullable().optional(),
  level: z.enum(["COUNTRY", "PROVINCE", "DISTRICT", "CITY", "LOCALITY"]),
  name: z.string().trim().min(2).max(100),
  nameUr: z.string().trim().optional(),
  slug: z.string().trim().min(2).max(120),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

const TaxonomySchema = z.object({
  kind: z.literal("TAXONOMY"),
  taxKind: z.enum(["PURPOSE", "CATEGORY", "SUBTYPE", "AMENITY", "MARLA_STANDARD"]),
  code: z.string().trim().min(2).max(60),
  labelEn: z.string().trim().min(2).max(120),
  labelUr: z.string().trim().optional(),
  active: z.boolean().default(true),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdminAuth();
    const [locations, taxonomy] = await Promise.all([
      db.locationNode.findMany({ orderBy: [{ level: "asc" }, { name: "asc" }] }),
      db.propertyTaxonomy.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] }),
    ]);
    return ok({ locations, taxonomy });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAdminCan("admin:config_manage", {}, { requireStepUp: true });
    const body = await request.json();

    if (body?.kind === "LOCATION") {
      const input = LocationSchema.parse(body);
      const node = await db.locationNode.upsert({
        where: { slug: input.slug },
        create: {
          parentId: input.parentId ?? null,
          level: input.level,
          name: input.name,
          nameUr: input.nameUr ?? null,
          slug: input.slug,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
        },
        update: {
          name: input.name,
          nameUr: input.nameUr ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
        },
      });
      await writeAuditLog({
        actorId: user.id,
        action: "LOCATION_UPSERTED",
        resourceType: "LocationNode",
        resourceId: node.id,
      });
      return ok(node, 201);
    }

    const input = TaxonomySchema.parse(body);
    const item = await db.propertyTaxonomy.upsert({
      where: { kind_code: { kind: input.taxKind, code: input.code } },
      create: {
        kind: input.taxKind,
        code: input.code,
        labelEn: input.labelEn,
        labelUr: input.labelUr ?? null,
        active: input.active,
      },
      update: {
        labelEn: input.labelEn,
        labelUr: input.labelUr ?? null,
        active: input.active,
      },
    });
    await writeAuditLog({
      actorId: user.id,
      action: "TAXONOMY_UPSERTED",
      resourceType: "PropertyTaxonomy",
      resourceId: item.id,
    });
    return ok(item, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
