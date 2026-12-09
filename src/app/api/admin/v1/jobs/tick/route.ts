import { NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { ok, handleApiError } from "@/lib/api-response";
import { requireAdminCan } from "@/lib/api-auth";
import { runJobsTick } from "@/jobs/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const jobSecret = request.headers.get("x-jobs-secret");
    if (jobSecret && jobSecret === getEnv().JOBS_API_SECRET) {
      const report = await runJobsTick();
      return ok(report);
    }

    await requireAdminCan("admin:config_manage", {}, { requireStepUp: true });
    const report = await runJobsTick();
    return ok(report);
  } catch (err) {
    return handleApiError(err);
  }
}
