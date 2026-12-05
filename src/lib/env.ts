import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_SECRET: z.string().min(16, "APP_SECRET must be at least 16 chars"),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_KEY must be a 64-char hex string (32 bytes)"),
  PAYMENT_WEBHOOK_SECRET: z.string().min(16, "PAYMENT_WEBHOOK_SECRET is required"),
  JOBS_API_SECRET: z.string().min(12, "JOBS_API_SECRET is required"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEV_SKIP_STAFF_MFA: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  GEMINI_API_KEY: z.string().optional().default(""),
  LOCAL_STORAGE_DIR: z.string().default("./storage/uploads"),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = EnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL ?? "file:./dev.db",
    APP_SECRET:
      process.env.APP_SECRET ??
      (process.env.NODE_ENV === "production" ? undefined : "dev-app-secret-change-in-production-32bytes-min"),
    ENCRYPTION_KEY:
      process.env.ENCRYPTION_KEY ??
      (process.env.NODE_ENV === "production"
        ? undefined
        : "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
    PAYMENT_WEBHOOK_SECRET:
      process.env.PAYMENT_WEBHOOK_SECRET ??
      (process.env.NODE_ENV === "production" ? undefined : "dev-payment-webhook-hmac-secret-change-me"),
    JOBS_API_SECRET:
      process.env.JOBS_API_SECRET ??
      (process.env.NODE_ENV === "production" ? undefined : "dev-jobs-runner-secret-change-me"),
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    NODE_ENV: process.env.NODE_ENV ?? "development",
    DEV_SKIP_STAFF_MFA: process.env.DEV_SKIP_STAFF_MFA ?? "false",
    GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? "",
    LOCAL_STORAGE_DIR: process.env.LOCAL_STORAGE_DIR ?? "./storage/uploads",
  });

  if (!parsed.success) {
    const formatted = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  // Hard security rule: DEV_SKIP_STAFF_MFA is always ignored in production
  const data = parsed.data;
  if (data.NODE_ENV === "production") {
    data.DEV_SKIP_STAFF_MFA = false;
  }

  cachedEnv = data;
  return data;
}
