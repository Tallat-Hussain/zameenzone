import { AppError } from "./api-response";
import { db } from "./db";
import { getEnv } from "./env";

interface Bucket {
  timestamps: number[];
}

const store = new Map<string, Bucket>();

export interface RateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
}

export function checkRateLimit({ key, limit, windowMs }: RateLimitOptions): {
  allowed: boolean;
  remaining: number;
  resetMs: number;
} {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    store.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      resetMs: Math.max(0, oldest + windowMs - now),
    };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);
  return {
    allowed: true,
    remaining: limit - bucket.timestamps.length,
    resetMs: windowMs,
  };
}

export function assertRateLimit(opts: RateLimitOptions): void {
  const res = checkRateLimit(opts);
  if (!res.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many requests. Please wait before trying again.",
      429,
      { retryAfterMs: res.resetMs },
    );
  }
}

/**
 * Distributed rate limiter backed by Upstash Redis REST API or PostgreSQL RateLimitBucket.
 */
export async function checkRateLimitDistributed({
  key,
  limit,
  windowMs,
}: RateLimitOptions): Promise<{ allowed: boolean; remaining: number; resetMs: number }> {
  const env = getEnv();

  // 1. Upstash Redis REST API (when configured)
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      const baseUrl = env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, "");
      const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));
      const res = await fetch(`${baseUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", `rl:${key}`],
          ["EXPIRE", `rl:${key}`, String(ttlSeconds), "NX"],
          ["PTTL", `rl:${key}`],
        ]),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data[0]?.result ?? 1);
        const pttl = Number(data[2]?.result ?? windowMs);
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetMs: Math.max(0, pttl),
        };
      }
    } catch {
      // Fall back cleanly to PostgreSQL bucket store
    }
  }

  // 2. PostgreSQL atomic bucket store
  const now = new Date();
  const nextExpiry = new Date(now.getTime() + windowMs);
  const rows = await db.$queryRaw<Array<{ count: number; expiresAt: Date }>>`
    INSERT INTO "RateLimitBucket" ("key", "count", "windowStart", "expiresAt")
    VALUES (${key}, 1, ${now}, ${nextExpiry})
    ON CONFLICT ("key") DO UPDATE
    SET
      "count" = CASE
        WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN 1
        ELSE "RateLimitBucket"."count" + 1
      END,
      "windowStart" = CASE
        WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${now}
        ELSE "RateLimitBucket"."windowStart"
      END,
      "expiresAt" = CASE
        WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${nextExpiry}
        ELSE "RateLimitBucket"."expiresAt"
      END
    RETURNING "count", "expiresAt";
  `;

  const count = rows[0]?.count ?? 1;
  const expiresAt = rows[0]?.expiresAt ? new Date(rows[0].expiresAt) : nextExpiry;
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    resetMs: Math.max(0, expiresAt.getTime() - now.getTime()),
  };
}

export async function assertRateLimitDistributed(opts: RateLimitOptions): Promise<void> {
  const res = await checkRateLimitDistributed(opts);
  if (!res.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many requests. Please wait before trying again.",
      429,
      { retryAfterMs: res.resetMs },
    );
  }
}

export function resetRateLimitsForTest(): void {
  store.clear();
}
