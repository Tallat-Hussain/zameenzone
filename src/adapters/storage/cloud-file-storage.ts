import path from "path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { del as blobDel, put as blobPut } from "@vercel/blob";
import { AppError } from "@/lib/api-response";
import { generateOpaqueToken } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { FileStorage, PresignedUploadResult, StoredFile } from "../interfaces";
import { LocalDiskFileStorage } from "../local/file-storage";

function safeStorageKey(folder: "public" | "private", filename: string): string {
  const safeExt = path.extname(filename).replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".bin";
  const id = generateOpaqueToken(12);
  return `${folder}/${id}${safeExt}`;
}

export class CloudFileStorage implements FileStorage {
  private readonly local = new LocalDiskFileStorage();
  private s3Client: S3Client | null = null;

  private hasS3Config(): boolean {
    const env = getEnv();
    return Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY);
  }

  private hasVercelBlob(): boolean {
    return Boolean(getEnv().BLOB_READ_WRITE_TOKEN);
  }

  private getS3Client(): S3Client {
    if (!this.s3Client) {
      const env = getEnv();
      this.s3Client = new S3Client({
        region: env.S3_REGION || "auto",
        ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
        forcePathStyle: Boolean(env.S3_ENDPOINT),
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      });
    }
    return this.s3Client;
  }

  private bucketForKey(storageKey: string): string {
    const env = getEnv();
    if (storageKey.startsWith("private/") && env.S3_PRIVATE_BUCKET) {
      return env.S3_PRIVATE_BUCKET;
    }
    return env.S3_BUCKET;
  }

  private ensureConfiguredOrDev(): "s3" | "blob" | "local" {
    if (this.hasS3Config()) return "s3";
    if (this.hasVercelBlob()) return "blob";
    if (getEnv().NODE_ENV === "production") {
      throw new AppError(
        "STORAGE_NOT_CONFIGURED",
        "Cloud object storage (S3/R2 or Vercel Blob) is required in production",
        503,
      );
    }
    return "local";
  }

  async createPresignedUpload(params: {
    folder: "public" | "private";
    filename: string;
    mimeType: string;
  }): Promise<PresignedUploadResult> {
    const backend = this.ensureConfiguredOrDev();
    const storageKey = safeStorageKey(params.folder, params.filename);

    if (backend === "s3") {
      const client = this.getS3Client();
      const bucket = this.bucketForKey(storageKey);
      const cmd = new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        ContentType: params.mimeType,
      });
      const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 300 });
      return {
        mode: "s3-presigned",
        storageKey,
        uploadUrl,
        headers: { "Content-Type": params.mimeType },
      };
    }

    return {
      mode: "server-upload",
      storageKey,
      uploadUrl: "/api/v1/media/upload",
    };
  }

  async getSignedDownloadUrl(storageKey: string, ttlSeconds = 60): Promise<string | null> {
    const backend = this.ensureConfiguredOrDev();
    if (backend !== "s3") return null;

    const client = this.getS3Client();
    const bucket = this.bucketForKey(storageKey);
    const cmd = new GetObjectCommand({ Bucket: bucket, Key: storageKey });
    return getSignedUrl(client, cmd, { expiresIn: ttlSeconds });
  }

  async save(params: {
    folder: "public" | "private";
    filename: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<StoredFile> {
    const backend = this.ensureConfiguredOrDev();
    if (backend === "local") {
      return this.local.save(params);
    }

    const env = getEnv();
    const storageKey = safeStorageKey(params.folder, params.filename);

    if (backend === "s3") {
      const client = this.getS3Client();
      const bucket = this.bucketForKey(storageKey);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: storageKey,
          Body: params.buffer,
          ContentType: params.mimeType,
        }),
      );

      const filePart = storageKey.replace(/^(public|private)\//, "");
      const publicUrl =
        params.folder === "public"
          ? env.S3_PUBLIC_BASE_URL
            ? `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, "")}/${storageKey}`
            : `/api/v1/media/public/${filePart}`
          : `/api/v1/media/private/${filePart}`;

      return {
        storageKey,
        publicUrl,
        sizeBytes: params.buffer.byteLength,
        mimeType: params.mimeType,
      };
    }

    // Vercel Blob backend (note: Vercel Blob access is public by URL; private evidence keys still stay behind access-checked route & optional token obfuscation)
    const blob = await blobPut(storageKey, params.buffer, {
      access: "public",
      contentType: params.mimeType,
      token: env.BLOB_READ_WRITE_TOKEN,
      addRandomSuffix: false,
    });
    const filePart = storageKey.replace(/^(public|private)\//, "");
    return {
      storageKey: `blob:${blob.url}`,
      publicUrl:
        params.folder === "public"
          ? blob.url
          : `/api/v1/media/private/${encodeURIComponent(filePart)}`,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const backend = this.ensureConfiguredOrDev();
    if (backend === "local") {
      return this.local.read(storageKey);
    }

    if (backend === "s3") {
      const client = this.getS3Client();
      const bucket = this.bucketForKey(storageKey);
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: storageKey }));
      if (!res.Body) {
        throw new AppError("NOT_FOUND", "Stored object empty", 404);
      }
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    }

    // Vercel Blob URL read
    const blobUrl = storageKey.startsWith("blob:") ? storageKey.slice(5) : storageKey;
    const res = await fetch(blobUrl);
    if (!res.ok) throw new AppError("NOT_FOUND", "Blob object not found", 404);
    return Buffer.from(await res.arrayBuffer());
  }

  async delete(storageKey: string): Promise<void> {
    const backend = this.ensureConfiguredOrDev();
    if (backend === "local") {
      return this.local.delete(storageKey);
    }
    if (backend === "s3") {
      const client = this.getS3Client();
      const bucket = this.bucketForKey(storageKey);
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }));
      return;
    }
    const blobUrl = storageKey.startsWith("blob:") ? storageKey.slice(5) : storageKey;
    await blobDel(blobUrl, { token: getEnv().BLOB_READ_WRITE_TOKEN });
  }
}
