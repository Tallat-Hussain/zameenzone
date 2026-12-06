import { NextRequest } from "next/server";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { sha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { runJobsTick } from "@/jobs/runner";

function verifyCronAuth(request: NextRequest): boolean {
  const env = getEnv();
  const secret = env.CRON_SECRET || env.JOBS_API_SECRET;
  if (!secret || (env.NODE_ENV === "production" && !env.CRON_SECRET)) {
    return false;
  }
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return false;
  return timingSafeEqualHex(sha256Hex(token), sha256Hex(secret));
}

async function handleCron(request: NextRequest) {
  try {
    if (!verifyCronAuth(request)) {
      return fail("UNAUTHORIZED", "Valid CRON_SECRET bearer token is required", 401);
    }
    const summary = await runJobsTick();
    return ok({ cron: "vercel-cron", ...summary });
  } catch (err) {
    return handleApiError(err);
  }
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
