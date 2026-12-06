import { NextRequest } from "next/server";
import { z } from "zod";
import sharp from "sharp";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { getAdapters } from "@/adapters/registry";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const FinalizeUploadSchema = z.object({
  storageKey: z.string().trim().min(4).max(300),
  filename: z.string().trim().min(1).max(160),
  declaredMimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  folder: z.enum(["public", "private"]).default("public"),
  listingId: z.string().optional(),
  mediaType: z.enum(["PHOTO", "FLOOR_PLAN"]).default("PHOTO"),
});

const MAX_BYTES = 8 * 1024 * 1024;

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("document:upload");
    const body = await request.json();
    const input = FinalizeUploadSchema.parse(body);

    if (!input.storageKey.startsWith(`${input.folder}/`)) {
      throw new AppError("INVALID_KEY", "Storage key folder mismatch", 400);
    }

    const adapters = getAdapters();
    const rawBuffer = await adapters.fileStorage.read(input.storageKey);

    if (rawBuffer.byteLength === 0 || rawBuffer.byteLength > MAX_BYTES) {
      await adapters.fileStorage.delete(input.storageKey).catch(() => {});
      throw new AppError("FILE_TOO_LARGE", "Uploaded object exceeds 8 MB limit", 400);
    }

    const scan = await adapters.virusScanner.scanBuffer(rawBuffer, input.filename, input.declaredMimeType);
    if (!scan.clean) {
      await adapters.fileStorage.delete(input.storageKey).catch(() => {});
      await writeAuditLog({
        actorId: user.id,
        action: "UPLOAD_QUARANTINED",
        resourceType: "Upload",
        resourceId: input.storageKey,
        payload: { threatName: scan.threatName, scanner: scan.scanner },
      });
      throw new AppError(
        "MALICIOUS_FILE_BLOCKED",
        `Uploaded object rejected by security scanner (${scan.threatName ?? "blocked"})`,
        400,
      );
    }

    let finalStorageKey = input.storageKey;
    let publicUrl = input.storageKey.startsWith("public/")
      ? `/api/v1/media/public/${input.storageKey.slice("public/".length)}`
      : `/api/v1/media/private/${input.storageKey.slice("private/".length)}`;
    let thumbnailUrl: string | null = null;
    let finalMime: string = input.declaredMimeType;
    let sizeBytes = rawBuffer.byteLength;
    let width: number | null = null;
    let height: number | null = null;

    if (input.declaredMimeType.startsWith("image/")) {
      const processed = sharp(rawBuffer)
        .rotate()
        .resize(1600, 1200, { fit: "inside", withoutEnlargement: true });
      const meta = await processed.metadata();
      width = meta.width ?? null;
      height = meta.height ?? null;
      const webpBuffer = await processed.webp({ quality: 82 }).toBuffer();

      const thumbBuffer = await sharp(rawBuffer)
        .rotate()
        .resize(400, 300, { fit: "cover" })
        .webp({ quality: 75 })
        .toBuffer();

      const savedMain = await adapters.fileStorage.save({
        folder: input.folder,
        filename: `${input.filename}.webp`,
        buffer: webpBuffer,
        mimeType: "image/webp",
      });
      const savedThumb = await adapters.fileStorage.save({
        folder: input.folder,
        filename: `${input.filename}-thumb.webp`,
        buffer: thumbBuffer,
        mimeType: "image/webp",
      });

      // Remove unoptimized raw object once optimized derivative is saved
      await adapters.fileStorage.delete(input.storageKey).catch(() => {});

      finalStorageKey = savedMain.storageKey;
      publicUrl = savedMain.publicUrl;
      thumbnailUrl = savedThumb.publicUrl;
      finalMime = "image/webp";
      sizeBytes = savedMain.sizeBytes;
    }

    if (input.listingId) {
      const listing = await db.listing.findUnique({ where: { id: input.listingId } });
      if (
        !listing ||
        (listing.authorId !== user.id &&
          !user.roles.some((r) => r.organizationId === listing.organizationId))
      ) {
        throw new AppError("FORBIDDEN", "Not allowed to attach media to this listing", 403);
      }

      const media = await db.listingMedia.create({
        data: {
          listingId: input.listingId,
          type: input.mediaType,
          url: publicUrl,
          storageKey: finalStorageKey,
          mimeType: finalMime,
          sizeBytes,
          width,
          height,
          scanStatus: "CLEAN",
        },
      });
      return ok({ storageKey: finalStorageKey, publicUrl, thumbnailUrl, mimeType: finalMime, sizeBytes, mediaId: media.id }, 201);
    }

    return ok({ storageKey: finalStorageKey, publicUrl, thumbnailUrl, mimeType: finalMime, sizeBytes }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
