import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import {
  createSociety,
  CreateSocietySchema,
  ImportGisSchema,
  importSocietyGisLayer,
} from "@/modules/gis/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const city = request.nextUrl.searchParams.get("city") ?? undefined;
    const societies = await db.society.findMany({
      where: city ? { city: { contains: city, mode: "insensitive" } } : undefined,
      include: {
        phases: { include: { blocks: true } },
        gisVersions: { orderBy: { createdAt: "desc" }, take: 5 },
        _count: { select: { plots: true, listings: true } },
      },
      orderBy: { name: "asc" },
    });
    return ok(societies);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth();
    const body = await request.json();
    if (body?.kind === "CREATE_SOCIETY") {
      const input = CreateSocietySchema.parse(body);
      const created = await createSociety(user, input);
      return ok(created, 201);
    }
    const input = ImportGisSchema.parse(body);
    const result = await importSocietyGisLayer(user, input);
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
