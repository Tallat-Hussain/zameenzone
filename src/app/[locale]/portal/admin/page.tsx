"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Play } from "lucide-react";

interface AdminData {
  stats: {
    usersCount: number;
    listingsCount: number;
    publishedCount: number;
    moderationPending: number;
    openFraudReports: number;
  };
  flags: Array<{ key: string; enabled: boolean; description: string }>;
  pendingApprovals: Array<{ id: string; actionType: string; targetType: string; targetId: string; requesterId: string }>;
  auditLogs: Array<{ id: string; seq: number; action: string; resourceType: string; resourceId: string; entryHash: string; createdAt: string }>;
  auditChain: { valid: boolean; checkedCount: number; brokenAtSeq?: number; reason?: string };
}

export default function AdminPortalPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/v1/admin/overview");
    const json = await res.json();
    if (!res.ok) {
      setError(json.error?.message || "Admin + MFA required");
      return;
    }
    setData(json.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleFlag(key: string, enabled: boolean, description: string) {
    await fetch("/api/v1/admin/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "FLAG", key, enabled: !enabled, description }),
    });
    load();
  }

  async function runJobsTick() {
    setMsg(null);
    const res = await fetch("/api/v1/admin/jobs/tick", { method: "POST" });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Job tick complete: ${JSON.stringify(json.data)}`);
      load();
    } else {
      setMsg(json.error?.message);
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card>
          <CardContent className="py-10 text-center text-sm text-red-700">
            {error}. Sign in as admin@zameenzone.pk with TOTP code (secret: JBSWY3DPEHPK3PXP).
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-500">Loading admin console...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Admin &amp; Security Operations Portal</h1>
          <p className="text-sm text-slate-600">
            Super-admins do not bypass private document or finance refund segregation (SRS §30).
          </p>
        </div>
        <Button onClick={runJobsTick}>
          <Play className="h-4 w-4" aria-hidden="true" />
          Trigger Background Jobs Tick
        </Button>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">{msg}</div>}

      <div className="grid gap-4 sm:grid-cols-5">
        <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Users</p><p className="font-display text-2xl font-bold">{data.stats.usersCount}</p></CardContent></Card>
        <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Total Listings</p><p className="font-display text-2xl font-bold">{data.stats.listingsCount}</p></CardContent></Card>
        <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Published</p><p className="font-display text-2xl font-bold text-[#0B4F3E]">{data.stats.publishedCount}</p></CardContent></Card>
        <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Moderation Queue</p><p className="font-display text-2xl font-bold text-[#C4872C]">{data.stats.moderationPending}</p></CardContent></Card>
        <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Open Fraud Reports</p><p className="font-display text-2xl font-bold text-red-600">{data.stats.openFraudReports}</p></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Feature Flags</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {data.flags.map((f) => (
              <div key={f.key} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                <div>
                  <p className="font-mono font-semibold text-slate-900">{f.key}</p>
                  <p className="text-slate-500">{f.description}</p>
                </div>
                <Button size="sm" variant={f.enabled ? "primary" : "outline"} onClick={() => toggleFlag(f.key, f.enabled, f.description)}>
                  {f.enabled ? "Enabled" : "Disabled"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Hash-Chained Audit Log Integrity</CardTitle>
            <Badge variant={data.auditChain.valid ? "emerald" : "red"}>
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {data.auditChain.valid ? `VERIFIED (${data.auditChain.checkedCount} rows)` : `BROKEN AT #${data.auditChain.brokenAtSeq}`}
            </Badge>
          </CardHeader>
          <CardContent className="max-h-72 space-y-1.5 overflow-y-auto text-[11px]">
            {data.auditLogs.map((a) => (
              <div key={a.id} className="rounded border border-slate-100 bg-slate-50 p-2">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>#{a.seq} {a.action}</span>
                  <span>{a.resourceType}</span>
                </div>
                <p className="font-mono text-[10px] text-slate-500 truncate">hash: {a.entryHash}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
