import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getCurrentSessionUser } from "@/lib/api-auth";
import { runAvmValuation, ValuationRequestSchema } from "@/modules/ai/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSessionUser();
    const body = await request.json();
    const input = ValuationRequestSchema.parse(body);
    const report = await runAvmValuation(session?.user.id ?? null, input);
    return ok(report);
  } catch (err) {
    return handleApiError(err);
  }
}
