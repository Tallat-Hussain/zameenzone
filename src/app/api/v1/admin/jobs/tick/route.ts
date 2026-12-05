import { NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { runJobsTick } from "@/jobs/runner";

export async function POST(request: NextRequest) {
  try {
    const jobSecret = request.headers.get("x-jobs-secret");
    if (jobSecret && jobSecret === getEnv().JOBS_API_SECRET) {
      const report = await runJobsTick();
      return ok(report);
    }

    await requireCan("admin:config_manage");
    const report = await runJobsTick();
    return ok(report);
  } catch (err) {
    if (err instanceof Error && err.message.includes("UNAUTHENTICATED")) {
      return fail("UNAUTHENTICATED", "Valid jobs secret or admin session required", 401);
    }
    return handleApiError(err);
  }
}
