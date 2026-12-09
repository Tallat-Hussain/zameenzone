"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AdminHealthPayload {
  status: string;
  surface: string;
  nodeEnv: string;
  dbConnected: boolean;
  dbLatencyMs: number;
  migrationsApplied: boolean;
  pendingMigrations: number;
  referenceDataReady: boolean;
  auditChain: { valid: boolean; checkedCount: number; brokenAtSeq?: number };
  lastJob: { jobName: string; status: string; ranAt: string } | null;
  integrations: {
    emailConfigured: boolean;
    emailProvider: string;
    emailWarning: string | null;
    s3Configured: boolean;
    blobConfigured: boolean;
    redisConfigured: boolean;
    cronConfigured: boolean;
    secretsConfigured: boolean;
    geminiConfigured: boolean;
  };
}

export default function AdminStatusPage() {
  const locale = useLocale();
  const [health, setHealth] = useState<AdminHealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/v1/health");
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || "Admin authentication with TOTP MFA is required.");
        setHealth(null);
      } else {
        setHealth(json.data);
      }
    } catch {
      setError("Failed to fetch system health status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-500">Loading protected system status...</div>;
  }

  if (error || !health) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Card>
          <CardHeader><CardTitle>Protected Admin Status</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-slate-600">{error}</p>
            <Link
              href={`/${locale}/admin/login`}
              className="inline-block rounded-lg bg-[#0B4F3E] px-5 py-2 text-xs font-semibold text-white"
            >
              Sign In on Admin Surface
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const rows: Array<{ label: string; ok: boolean; detail: string }> = [
    { label: "Surface & Mode", ok: health.surface === "admin", detail: `surface=${health.surface}, nodeEnv=${health.nodeEnv}` },
    { label: "PostgreSQL Database", ok: health.dbConnected, detail: `Connected (${health.dbLatencyMs} ms)` },
    { label: "Prisma Migrations", ok: health.migrationsApplied && health.pendingMigrations === 0, detail: health.migrationsApplied ? "Applied" : "Missing migrations" },
    { label: "Reference Seed Data", ok: health.referenceDataReady, detail: health.referenceDataReady ? "Ready" : "Incomplete (run npm run db:seed:reference)" },
    {
      label: "Email Provider",
      ok: health.integrations.emailConfigured,
      detail: health.integrations.emailWarning
        ? `${health.integrations.emailProvider} (${health.integrations.emailWarning})`
        : health.integrations.emailProvider,
    },
    {
      label: "Object Storage",
      ok: health.integrations.s3Configured || health.integrations.blobConfigured,
      detail: health.integrations.s3Configured ? "S3/R2" : health.integrations.blobConfigured ? "Vercel Blob" : "Unconfigured (prod uploads fail closed)",
    },
    {
      label: "Rate Limit Backend",
      ok: true,
      detail: health.integrations.redisConfigured ? "Upstash Redis REST" : "PostgreSQL RateLimitBucket fallback",
    },
    { label: "CRON_SECRET", ok: health.integrations.cronConfigured, detail: health.integrations.cronConfigured ? "Configured" : "Not configured" },
    { label: "Session & Encryption Secrets", ok: health.integrations.secretsConfigured, detail: health.integrations.secretsConfigured ? "Configured & distinct" : "Check secrets" },
    { label: "Audit Hash Chain", ok: health.auditChain.valid, detail: `${health.auditChain.checkedCount} entries verified` },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Protected System Status</h1>
          <p className="text-xs text-slate-600">Non-secret runtime diagnostics for ZAMEENZONE infrastructure.</p>
        </div>
        <Button size="sm" variant="outline" onClick={load}>Refresh</Button>
      </div>

      <Card>
        <CardContent className="divide-y divide-slate-100 py-2">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900">{r.label}</p>
                <p className="text-slate-600">{r.detail}</p>
              </div>
              <Badge variant={r.ok ? "emerald" : "red"}>{r.ok ? "PASS" : "CHECK"}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
