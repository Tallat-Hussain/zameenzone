import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/api-response";
import { getAdapters } from "@/adapters/registry";
import { AuthContextUser, can } from "@/lib/authz";
import { toListingApiDto } from "@/modules/listings/service";
import { writeAuditLog } from "@/lib/audit";

export const CreateSocietySchema = z.object({
  name: z.string().trim().min(3).max(140),
  city: z.string().trim().min(2).max(80),
  province: z.string().trim().min(2).max(80).default("Punjab"),
  authorityName: z.string().trim().max(120).optional(),
  nocStatus: z.enum(["APPROVED", "UNDER_PROCESS", "PROPOSED"]).default("PROPOSED"),
  nocReference: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  latitude: z.number().min(23).max(37.5).default(30.6682),
  longitude: z.number().min(60.5).max(78).default(73.1114),
  organizationId: z.string().optional(),
});

export async function createSociety(user: AuthContextUser, input: z.infer<typeof CreateSocietySchema>) {
  if (!can(user, "society:manage", { organizationId: input.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to create or manage societies", 403);
  }

  const slug = `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;
  const created = await db.society.create({
    data: {
      name: input.name,
      slug,
      city: input.city,
      province: input.province,
      authorityName: input.authorityName ?? null,
      nocStatus: input.nocStatus,
      nocReference: input.nocReference ?? null,
      description: input.description ?? null,
      latitude: input.latitude,
      longitude: input.longitude,
      organizationId: input.organizationId ?? null,
      gisSource: "Society Representative Submission",
      phases: {
        create: {
          name: "Phase 1",
          slug: "phase-1",
          blocks: {
            create: { name: "Block A", slug: "block-a" },
          },
        },
      },
    },
    include: { phases: { include: { blocks: true } } },
  });

  await writeAuditLog({
    actorId: user.id,
    action: "SOCIETY_CREATED",
    resourceType: "Society",
    resourceId: created.id,
    payload: { name: created.name, city: created.city },
  });
  return created;
}

export const ImportGisSchema = z.object({
  societyId: z.string().min(1),
  format: z.enum(["GEOJSON", "KML"]),
  source: z.string().trim().min(2).max(120),
  version: z.string().trim().min(1).max(30),
  layoutStatus: z.enum(["APPROVED", "PROPOSED"]).default("PROPOSED"),
  rawData: z.string().min(10),
});

export async function spatialSearchListings(params: {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  polygonGeoJson?: string;
  city?: string;
  purpose?: string;
}) {
  const geo = getAdapters().geoRepository;
  const now = new Date();

  // Compute SQL bounding-box prefilter for radius or polygon queries (works across all Postgres providers)
  let bboxFilter: {
    latitude: { gte: number; lte: number };
    longitude: { gte: number; lte: number };
  } | null = null;

  if (params.lat !== undefined && params.lng !== undefined && params.radiusKm !== undefined) {
    const latDelta = params.radiusKm / 110.574;
    const lngDelta = params.radiusKm / (111.32 * Math.max(0.1, Math.cos((params.lat * Math.PI) / 180)));
    bboxFilter = {
      latitude: { gte: params.lat - latDelta, lte: params.lat + latDelta },
      longitude: { gte: params.lng - lngDelta, lte: params.lng + lngDelta },
    };
  } else if (params.polygonGeoJson) {
    try {
      const parsed = JSON.parse(params.polygonGeoJson);
      const geom = parsed.type === "Feature" ? parsed.geometry : parsed;
      const ring: number[][] =
        geom.type === "Polygon"
          ? geom.coordinates?.[0] ?? []
          : geom.type === "MultiPolygon"
            ? geom.coordinates?.[0]?.[0] ?? []
            : [];
      if (ring.length > 0) {
        const lngs = ring.map((c) => Number(c[0])).filter(Number.isFinite);
        const lats = ring.map((c) => Number(c[1])).filter(Number.isFinite);
        if (lngs.length > 0 && lats.length > 0) {
          bboxFilter = {
            latitude: { gte: Math.min(...lats), lte: Math.max(...lats) },
            longitude: { gte: Math.min(...lngs), lte: Math.max(...lngs) },
          };
        }
      }
    } catch {
      // Invalid GeoJSON handled below
    }
  }

  const candidates = await db.listing.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      ...(params.purpose ? { purpose: params.purpose } : {}),
      property: {
        deletedAt: null,
        latitude: bboxFilter ? bboxFilter.latitude : { not: null },
        longitude: bboxFilter ? bboxFilter.longitude : { not: null },
        ...(params.city ? { city: { contains: params.city, mode: "insensitive" } } : {}),
      },
    },
    include: {
      property: true,
      media: { take: 1 },
      verifications: { where: { status: "APPROVED_BADGE" } },
    },
    take: 500,
  });

  const filtered = candidates.filter((c) => {
    const lat = c.property.latitude;
    const lng = c.property.longitude;
    if (lat === null || lng === null) return false;

    if (params.polygonGeoJson) {
      return geo.isPointInPolygon({ lat, lng }, params.polygonGeoJson);
    }
    if (params.lat !== undefined && params.lng !== undefined && params.radiusKm !== undefined) {
      return geo.withinRadius({ lat: params.lat, lng: params.lng }, { lat, lng }, params.radiusKm);
    }
    return true;
  });

  // Compute heatmap grid buckets (locality/city average price/sqft)
  const buckets = new Map<string, { latSum: number; lngSum: number; ppsfSum: number; count: number }>();
  for (const l of filtered) {
    if (l.property.latitude === null || l.property.longitude === null || l.property.normalizedAreaSqFt <= 0) continue;
    const key = `${l.property.city}:${l.property.locality}`;
    const ppsf = Number(l.pricePaisa) / 100 / l.property.normalizedAreaSqFt;
    const prev = buckets.get(key) ?? { latSum: 0, lngSum: 0, ppsfSum: 0, count: 0 };
    buckets.set(key, {
      latSum: prev.latSum + l.property.latitude,
      lngSum: prev.lngSum + l.property.longitude,
      ppsfSum: prev.ppsfSum + ppsf,
      count: prev.count + 1,
    });
  }

  const heatmap = Array.from(buckets.entries()).map(([label, b]) => ({
    label,
    lat: b.latSum / b.count,
    lng: b.lngSum / b.count,
    avgPricePerSqFt: Math.round(b.ppsfSum / b.count),
    sampleSize: b.count,
  }));

  return {
    items: filtered.map(toListingApiDto),
    total: filtered.length,
    heatmap,
    disclaimer: "Maps and plot boundaries are informational only and do not imply legal ownership certification (BR-019).",
  };
}

export async function searchPlots(params: {
  societyId?: string;
  plotNumber?: string;
  plotType?: string;
  layoutStatus?: string;
}) {
  return db.plotPolygon.findMany({
    where: {
      ...(params.societyId ? { societyId: params.societyId } : {}),
      ...(params.plotNumber ? { plotNumber: { contains: params.plotNumber } } : {}),
      ...(params.plotType ? { plotType: params.plotType } : {}),
      ...(params.layoutStatus ? { layoutStatus: params.layoutStatus } : {}),
    },
    include: {
      society: { select: { id: true, name: true, slug: true, city: true, nocStatus: true } },
      phase: { select: { id: true, name: true, layoutStatus: true } },
      block: { select: { id: true, name: true } },
      listings: {
        where: { status: "PUBLISHED" },
        select: { id: true, listingCode: true, title: true, pricePaisa: true },
      },
    },
    take: 250,
    orderBy: { plotNumber: "asc" },
  });
}

function parseKmlCoordinatesToGeoJsonFeatures(kml: string) {
  const features: Array<{
    type: "Feature";
    properties: { plotNumber: string };
    geometry: { type: "Polygon"; coordinates: number[][][] };
  }> = [];
  const placemarkRegex = /<Placemark>([\s\S]*?)<\/Placemark>/gi;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = placemarkRegex.exec(kml)) !== null) {
    const block = match[1] ?? "";
    const nameMatch = block.match(/<name>(.*?)<\/name>/i);
    const coordsMatch = block.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    if (coordsMatch) {
      const ring = (coordsMatch[1] ?? "")
        .trim()
        .split(/\s+/)
        .map((pair) => {
          const [lng, lat] = pair.split(",").map(Number);
          return [lng ?? 0, lat ?? 0];
        })
        .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
      if (ring.length >= 4) {
        features.push({
          type: "Feature",
          properties: { plotNumber: nameMatch?.[1]?.trim() || `KML-${idx++}` },
          geometry: { type: "Polygon", coordinates: [ring] },
        });
      }
    }
  }
  return features;
}

export async function importSocietyGisLayer(
  user: AuthContextUser,
  input: z.infer<typeof ImportGisSchema>,
) {
  const society = await db.society.findUnique({ where: { id: input.societyId } });
  if (!society) throw new AppError("NOT_FOUND", "Society not found", 404);

  if (!can(user, "society:manage", { organizationId: society.organizationId })) {
    throw new AppError("FORBIDDEN", "Not authorized to upload GIS layers for this society", 403);
  }

  let features: Array<{
    properties?: { plotNumber?: string; plotType?: string; areaSqFt?: number };
    geometry?: { type: string; coordinates: number[][][] };
  }> = [];

  if (input.format === "GEOJSON") {
    try {
      const parsed = JSON.parse(input.rawData);
      features = parsed.type === "FeatureCollection" ? parsed.features ?? [] : [parsed];
    } catch {
      throw new AppError("INVALID_GEOJSON", "Invalid GeoJSON payload", 400);
    }
  } else {
    features = parseKmlCoordinatesToGeoJsonFeatures(input.rawData);
  }

  const geo = getAdapters().geoRepository;
  const existingPlots = await db.plotPolygon.findMany({
    where: { societyId: society.id },
    select: { id: true, plotNumber: true, geometryJson: true },
  });

  let overlapCount = 0;
  let importedCount = 0;

  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    if (!feat?.geometry || feat.geometry.type !== "Polygon") continue;
    const geomStr = JSON.stringify(feat.geometry);
    const hasOverlap = existingPlots.some((ep) => geo.detectPolygonOverlap(geomStr, ep.geometryJson));
    if (hasOverlap) overlapCount++;

    const ring = feat.geometry.coordinates[0] ?? [];
    const avgLng = ring.reduce((s, c) => s + (c[0] ?? 0), 0) / Math.max(1, ring.length);
    const avgLat = ring.reduce((s, c) => s + (c[1] ?? 0), 0) / Math.max(1, ring.length);

    await db.plotPolygon.create({
      data: {
        societyId: society.id,
        plotNumber: feat.properties?.plotNumber ?? `IMP-${i + 1}`,
        plotType: feat.properties?.plotType ?? "RESIDENTIAL",
        areaSqFt: feat.properties?.areaSqFt ?? 2250,
        layoutStatus: input.layoutStatus,
        latitude: avgLat,
        longitude: avgLng,
        geometryJson: geomStr,
        source: input.source,
        version: input.version,
      },
    });
    importedCount++;
  }

  const layerVersion = await db.gisLayerVersion.create({
    data: {
      societyId: society.id,
      version: input.version,
      format: input.format,
      source: input.source,
      uploadedById: user.id,
      featureCount: importedCount,
      overlapCount,
    },
  });

  await db.society.update({
    where: { id: society.id },
    data: {
      gisVersion: input.version,
      gisSource: input.source,
      gisUpdatedAt: new Date(),
    },
  });

  await writeAuditLog({
    actorId: user.id,
    action: "GIS_LAYER_IMPORTED",
    resourceType: "GisLayerVersion",
    resourceId: layerVersion.id,
    payload: { societyId: society.id, importedCount, overlapCount },
  });

  return { importedCount, overlapCount, layerVersion };
}
