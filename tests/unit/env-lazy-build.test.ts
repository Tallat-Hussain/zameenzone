import { describe, it, expect, afterEach } from "vitest";
import { getEnv, resetEnvCacheForTest } from "@/lib/env";
import { db } from "@/lib/db";

describe("Lazy Env & Build-Phase Safety", () => {
  const envSnapshot = { ...process.env };

  afterEach(() => {
    process.env = { ...envSnapshot };
    resetEnvCacheForTest();
  });

  it("allows getEnv() and importing db during NEXT_PHASE=phase-production-build with zero secrets or DB URL", () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    process.env.NEXT_PHASE = "phase-production-build";
    delete process.env.DATABASE_URL;
    delete process.env.DIRECT_URL;
    delete process.env.APP_SECRET;
    delete process.env.ADMIN_SESSION_SECRET;
    delete process.env.ENCRYPTION_KEY;
    delete process.env.PAYMENT_WEBHOOK_SECRET;
    delete process.env.JOBS_API_SECRET;
    delete process.env.APP_SURFACE;
    resetEnvCacheForTest();

    expect(db).toBeDefined();
    const env = getEnv();
    expect(env.APP_SURFACE).toBe("public");
    expect(env.DATABASE_URL).toContain("postgresql://");
  });

  it("still fails closed at runtime in production when secrets or DATABASE_URL are missing", () => {
    (process.env as Record<string, string>).NODE_ENV = "production";
    delete process.env.NEXT_PHASE;
    delete process.env.DATABASE_URL;
    delete process.env.APP_SECRET;
    resetEnvCacheForTest();

    expect(() => getEnv()).toThrow(/Invalid environment configuration/);
  });
});
