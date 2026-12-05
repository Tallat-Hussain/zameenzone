import fs from "fs/promises";
import path from "path";
import { getEnv } from "@/lib/env";
import { generateOpaqueToken } from "@/lib/crypto";
import { FileStorage, StoredFile } from "../interfaces";

export class LocalDiskFileStorage implements FileStorage {
  private get baseDir(): string {
    return path.resolve(process.cwd(), getEnv().LOCAL_STORAGE_DIR);
  }

  async save(params: {
    folder: "public" | "private";
    filename: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<StoredFile> {
    const safeExt = path.extname(params.filename).replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".bin";
    const id = generateOpaqueToken(12);
    const storageKey = `${params.folder}/${id}${safeExt}`;
    const fullPath = path.resolve(this.baseDir, storageKey);

    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error("Invalid storage path");
    }

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, params.buffer);

    const publicUrl =
      params.folder === "public"
        ? `/api/v1/media/public/${id}${safeExt}`
        : `/api/v1/media/private/${id}${safeExt}`;

    return {
      storageKey,
      publicUrl,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const normalized = storageKey.replace(/^\/+/, "");
    const fullPath = path.resolve(this.baseDir, normalized);
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error("Invalid storage path traversal attempt");
    }
    return fs.readFile(fullPath);
  }

  async delete(storageKey: string): Promise<void> {
    const normalized = storageKey.replace(/^\/+/, "");
    const fullPath = path.resolve(this.baseDir, normalized);
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error("Invalid storage path traversal attempt");
    }
    await fs.rm(fullPath, { force: true });
  }
}
