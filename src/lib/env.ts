import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().optional().default(""),
  DATABASE_URL_TEST: z.string().optional().default(""),
  APP_SURFACE: z.enum(["public", "admin"]).default("public"),
  PUBLIC_APP_URL: z.string().url().optional().default("http://localhost:3000"),
  ADMIN_APP_URL: z.string().url().optional().default("http://localhost:3001"),
  APP_SECRET: z.string().min(16, "APP_SECRET must be at least 16 chars"),
  ADMIN_SESSION_SECRET: z.string().min(16, "ADMIN_SESSION_SECRET must be at least 16 chars"),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_KEY must be a 64-char hex string (32 bytes)"),
  PAYMENT_WEBHOOK_SECRET: z.string().min(16, "PAYMENT_WEBHOOK_SECRET is required"),
  JOBS_API_SECRET: z.string().min(12, "JOBS_API_SECRET is required"),
  CRON_SECRET: z.string().optional().default(""),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  ENABLE_DEV_OUTBOX: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  DEV_SKIP_STAFF_MFA: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  BOOTSTRAP_ADMIN_EMAIL: z.string().optional().default(""),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default("ZAMEENZONE <no-reply@zameenzone.pk>"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_SECURE: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  S3_BUCKET: z.string().optional().default(""),
  S3_PRIVATE_BUCKET: z.string().optional().default(""),
  S3_REGION: z.string().optional().default("auto"),
  S3_ENDPOINT: z.string().optional().default(""),
  S3_ACCESS_KEY_ID: z.string().optional().default(""),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(""),
  S3_PUBLIC_BASE_URL: z.string().optional().default(""),
  BLOB_READ_WRITE_TOKEN: z.string().optional().default(""),
  LOCAL_STORAGE_DIR: z.string().default("./storage/uploads"),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(""),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let cachedEnv: AppEnv | null = null;

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}

export function getEnv(): AppEnv {
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (cachedEnv && !isBuildPhase) return cachedEnv;

  const isProd = process.env.NODE_ENV === "production";
  const isTest = process.env.NODE_ENV === "test";
  // Skip strict secret/DB requirements only during Next.js static build evaluation or non-production
  const allowBuildOrDevDefaults = isBuildPhase || !isProd;

  const nonEmpty = (val: string | undefined) => (val && val.trim().length > 0 ? val : undefined);

  const resolvedDbUrl =
    isTest && nonEmpty(process.env.DATABASE_URL_TEST)
      ? process.env.DATABASE_URL_TEST
      : nonEmpty(process.env.DATABASE_URL) ??
        (allowBuildOrDevDefaults
          ? "postgresql://postgres@127.0.0.1:5433/zameenzone_dev?schema=public"
          : undefined);

  const parsed = EnvSchema.safeParse({
    DATABASE_URL: resolvedDbUrl,
    DIRECT_URL: nonEmpty(process.env.DIRECT_URL) ?? resolvedDbUrl ?? "",
    DATABASE_URL_TEST: process.env.DATABASE_URL_TEST ?? "",
    APP_SURFACE: process.env.APP_SURFACE === "admin" ? "admin" : "public",
    PUBLIC_APP_URL:
      nonEmpty(process.env.PUBLIC_APP_URL) ??
      nonEmpty(process.env.NEXT_PUBLIC_APP_URL) ??
      "http://localhost:3000",
    ADMIN_APP_URL: nonEmpty(process.env.ADMIN_APP_URL) ?? "http://localhost:3001",
    APP_SECRET:
      nonEmpty(process.env.APP_SECRET) ??
      (allowBuildOrDevDefaults ? "dev-app-secret-change-in-production-32bytes-min" : undefined),
    ADMIN_SESSION_SECRET:
      nonEmpty(process.env.ADMIN_SESSION_SECRET) ??
      (allowBuildOrDevDefaults ? "dev-admin-session-secret-change-in-production-32b" : undefined),
    ENCRYPTION_KEY:
      nonEmpty(process.env.ENCRYPTION_KEY) ??
      (allowBuildOrDevDefaults
        ? "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        : undefined),
    PAYMENT_WEBHOOK_SECRET:
      nonEmpty(process.env.PAYMENT_WEBHOOK_SECRET) ??
      (allowBuildOrDevDefaults ? "dev-payment-webhook-hmac-secret-change-me" : undefined),
    JOBS_API_SECRET:
      nonEmpty(process.env.JOBS_API_SECRET) ??
      (allowBuildOrDevDefaults ? "dev-jobs-runner-secret-change-me" : undefined),
    CRON_SECRET:
      nonEmpty(process.env.CRON_SECRET) ??
      (allowBuildOrDevDefaults ? "dev-cron-secret-change-me" : ""),
    NEXT_PUBLIC_APP_URL: nonEmpty(process.env.NEXT_PUBLIC_APP_URL) ?? "http://localhost:3000",
    NODE_ENV: process.env.NODE_ENV ?? "development",
    ENABLE_DEV_OUTBOX: process.env.ENABLE_DEV_OUTBOX ?? "false",
    DEV_SKIP_STAFF_MFA: process.env.DEV_SKIP_STAFF_MFA ?? "false",
    BOOTSTRAP_ADMIN_EMAIL: process.env.BOOTSTRAP_ADMIN_EMAIL ?? "",
    RESEND_API_KEY: process.env.RESEND_API_KEY ?? "",
    EMAIL_FROM: process.env.EMAIL_FROM ?? "ZAMEENZONE <no-reply@zameenzone.pk>",
    SMTP_HOST: process.env.SMTP_HOST ?? "",
    SMTP_PORT: process.env.SMTP_PORT ?? "587",
    SMTP_USER: process.env.SMTP_USER ?? "",
    SMTP_PASS: process.env.SMTP_PASS ?? "",
    SMTP_SECURE: process.env.SMTP_SECURE ?? "false",
    S3_BUCKET: process.env.S3_BUCKET ?? "",
    S3_PRIVATE_BUCKET: process.env.S3_PRIVATE_BUCKET ?? "",
    S3_REGION: process.env.S3_REGION ?? "auto",
    S3_ENDPOINT: process.env.S3_ENDPOINT ?? "",
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID ?? "",
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY ?? "",
    S3_PUBLIC_BASE_URL: process.env.S3_PUBLIC_BASE_URL ?? "",
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN ?? "",
    LOCAL_STORAGE_DIR: process.env.LOCAL_STORAGE_DIR ?? "./storage/uploads",
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL ?? "",
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN ?? "",
    GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? "",
  });

  if (!parsed.success) {
    const formatted = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  // Hard security rules in production: never skip staff MFA and never enable dev outbox
  const data = parsed.data;
  if (data.NODE_ENV === "production") {
    data.DEV_SKIP_STAFF_MFA = false;
    data.ENABLE_DEV_OUTBOX = false;
  }

  if (!isBuildPhase) {
    cachedEnv = data;
  }
  return data;
}
