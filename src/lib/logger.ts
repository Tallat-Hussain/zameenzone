const SENSITIVE_KEY_RE =
  /password|secret|token|authorization|cookie|cnic|passport|encryption_key|database_url|direct_url|api_key|webhook/i;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value
      .replace(/\b\d{5}-?\d{7}-?\d\b/g, "[REDACTED_CNIC]")
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = sanitizeValue(v, depth + 1);
    }
  }
  return out;
}

export function logInfo(event: string, meta?: Record<string, unknown>) {
  console.info(
    JSON.stringify({
      level: "info",
      event,
      ts: new Date().toISOString(),
      ...(meta ? { meta: sanitizeValue(meta) } : {}),
    }),
  );
}

export function logWarn(event: string, meta?: Record<string, unknown>) {
  console.warn(
    JSON.stringify({
      level: "warn",
      event,
      ts: new Date().toISOString(),
      ...(meta ? { meta: sanitizeValue(meta) } : {}),
    }),
  );
}

export function logError(event: string, err: unknown, meta?: Record<string, unknown>) {
  const message = err instanceof Error ? err.message : String(err ?? "Unknown error");
  console.error(
    JSON.stringify({
      level: "error",
      event,
      message: sanitizeValue(message),
      ts: new Date().toISOString(),
      ...(meta ? { meta: sanitizeValue(meta) } : {}),
    }),
  );
}
