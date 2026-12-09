import { db } from "@/lib/db";
import { ok, fail } from "@/lib/api-response";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await db.$queryRaw`SELECT 1`;
    return ok({
      status: "ok",
      db: "connected",
      timestamp,
    });
  } catch (err) {
    logError("health.public.db_unavailable", err);
    return fail("SERVICE_UNAVAILABLE", "Service temporarily unavailable", 503);
  }
}
