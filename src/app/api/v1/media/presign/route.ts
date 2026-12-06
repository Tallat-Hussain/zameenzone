import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { getAdapters } from "@/adapters/registry";

const PresignSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  sizeBytes: z.number().int().min(1).max(8 * 1024 * 1024),
  folder: z.enum(["public", "private"]).default("public"),
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    await requireCan("document:upload");
    const body = await request.json();
    const input = PresignSchema.parse(body);

    const fileStorage = getAdapters().fileStorage;
    if (!fileStorage.createPresignedUpload) {
      throw new AppError("NOT_SUPPORTED", "Presigned uploads unavailable on active storage adapter", 501);
    }

    const res = await fileStorage.createPresignedUpload({
      folder: input.folder,
      filename: input.filename,
      mimeType: input.mimeType,
    });

    return ok(res, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
