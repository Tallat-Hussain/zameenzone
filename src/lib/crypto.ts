import crypto from "crypto";
import { getEnv } from "./env";

const ALGORITHM = "aes-256-gcm";

export function encryptSensitive(plaintext: string): string {
  const key = Buffer.from(getEnv().ENCRYPTION_KEY, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSensitive(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payload format");
  }
  const [ivHex, tagHex, dataHex] = parts as [string, string, string];
  const key = Buffer.from(getEnv().ENCRYPTION_KEY, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]);
  return decrypted.toString("utf8");
}

export function maskCnic(cnic: string): string {
  const digits = cnic.replace(/[^0-9]/g, "");
  if (digits.length < 6) return "*****-*******-*";
  const prefix = digits.slice(0, 5);
  const last = digits.slice(-1);
  return `${prefix}-*******-${last}`;
}

export function maskPassport(passport: string): string {
  const trimmed = passport.trim();
  if (trimmed.length <= 4) return "****";
  return `${trimmed.slice(0, 2)}***${trimmed.slice(-2)}`;
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function hmacSha256Hex(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "cnic",
  "cnicencrypted",
  "passport",
  "passportencrypted",
  "otp",
  "secret",
  "mfasecret",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
]);

export function redactForLog(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactForLog);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else if (typeof v === "bigint") {
        out[k] = v.toString();
      } else {
        out[k] = redactForLog(v);
      }
    }
    return out;
  }
  if (typeof value === "bigint") return value.toString();
  return value;
}
