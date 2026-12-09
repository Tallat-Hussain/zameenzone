import { NextRequest } from "next/server";
import { ok, handleApiError } from "@/lib/api-response";
import { getClientIpAndUa } from "@/lib/api-auth";
import { assertRateLimitDistributed } from "@/lib/rate-limit";
import { RegisterSchema } from "@/modules/auth/validators";
import { registerUser } from "@/modules/auth/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const meta = await getClientIpAndUa();
    await assertRateLimitDistributed({ key: `reg:ip:${meta.ipAddress}`, limit: 15, windowMs: 60_000 });
    const body = await request.json();
    const input = RegisterSchema.parse(body);
    await assertRateLimitDistributed({ key: `reg:email:${input.email}`, limit: 5, windowMs: 60_000 });
    const result = await registerUser(input, meta);
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
