import { NextRequest } from "next/server";
import sharp from "sharp";
import { ok, handleApiError, AppError } from "@/lib/api-response";
import { requireCan } from "@/lib/api-auth";
import { getAdapters } from "@/adapters/registry";
import { db } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const MAX_BYTES = 8 * 1024 * 1024;

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCan("document:upload");
    const formData = await request.formData();
    const file = formData.get("file");
    const folder = formData.get("folder") === "private" ? "private" : "public";
    const listingId = typeof formData.get("listingId") === "string" ? String(formData.get("listingId")) : null;
    const mediaType = formData.get("mediaType") === "FLOOR_PLAN" ? "FLOOR_PLAN" : "PHOTO";

    if (!(file instanceof File)) {
      throw new AppError("FILE_REQUIRED", "A valid file upload is required", 400);
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      throw new AppError("FILE_TOO_LARGE", "File size must be between 1 byte and 8 MB", 400);
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const adapters = getAdapters();
    const scan = await adapters.virusScanner.scanBuffer(rawBuffer, file.name, file.type);

    if (!scan.clean) {
      await writeAuditLog({
        actorId: user.id,
        action: "UPLOAD_QUARANTINED",
        resourceType: "Upload",
        resourceId: file.name,
        payload: { threatName: scan.threatName, scanner: scan.scanner },
      });
      throw new AppError(
        "MALICIOUS_FILE_BLOCKED",
        `Upload rejected by security scanner (${scan.threatName ?? "blocked"})`,
        400,
      );
    }

    let finalBuffer: Buffer = rawBuffer;
    let finalMime = file.type;
    let width: number | undefined;
    let height: number | undefined;

    if (file.type.startsWith("image/")) {
      const processed = sharp(rawBuffer).rotate().resize(1600, 1200, { fit: "inside", withoutEnlargement: true });
      const meta = await processed.metadata();
      width = meta.width;
      height = meta.height;
      finalBuffer = await processed.webp({ quality: 82 }).toBuffer();
      finalMime = "image/webp";
    }

    const stored = await adapters.fileStorage.save({
      folder,
      filename: finalMime === "image/webp" ? `${file.name}.webp` : file.name,
      buffer: finalBuffer,
      mimeType: finalMime,
    });

    if (listingId) {
      const listing = await db.listing.findUnique({ where: { id: listingId } });
      if (!listing || (listing.authorId !== user.id && !user.roles.some((r) => r.organizationId === listing.organizationId))) {
        throw new AppError("FORBIDDEN", "Not allowed to attach media to this listing", 403);
      }
      const media = await db.listingMedia.create({
        data: {
          listingId,
          type: mediaType,
          url: stored.publicUrl,
          storageKey: stored.storageKey,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          width: width ?? null,
          height: height ?? null,
          scanStatus: "CLEAN",
        },
      });
      return ok({ ...stored, mediaId: media.id }, 201);
    }

    return ok(stored, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
