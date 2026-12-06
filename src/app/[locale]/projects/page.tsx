"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Building2, CheckCircle2, Clock } from "lucide-react";

interface ProjectUnit {
  id: string;
  unitCode: string;
  unitType: string;
  areaSqFt: number;
  pricePaisa: string;
  status: string;
}

interface ProjectItem {
  id: string;
  name: string;
  city: string;
  locality: string;
  description: string;
  nocNumber: string | null;
  nocAuthority: string | null;
  nocStatus: string;
  possessionDate: string | null;
  minPriceRupees: number;
  maxPriceRupees: number;
  organization: { name: string };
  unitCounts: { total: number; available: number; reserved: number; sold: number };
  installments: Array<{ name: string; downPaymentPct: number; possessionPct: number; months: number }>;
  updates: Array<{ title: string; summary: string; progressPct: number }>;
  phases: Array<{
    id: string;
    name: string;
    buildings: Array<{
      id: string;
      name: string;
      floors: Array<{ id: string; label: string; units: ProjectUnit[] }>;
    }>;
  }>;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/v1/projects");
    const json = await res.json();
    if (json.success) setProjects(json.data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function reserveUnit(unitId: string, unitCode: string) {
    setMsg(null);
    const res = await fetch("/api/v1/projects/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unitId, holdMinutes: 60 }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ ok: false, text: json.error?.message || "Sign in required to reserve units." });
      return;
    }
    setMsg({ ok: true, text: `Unit ${unitCode} exclusively reserved for 60 minutes (atomic lock).` });
    load();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">New Developer Projects &amp; Unit Inventory</h1>
          <p className="text-sm text-slate-600">
            Browse Project &gt; Phase &gt; Building &gt; Floor &gt; Unit inventory with atomic concurrency-safe reservations.
          </p>
        </div>
        <Badge variant="emerald">LIVE INVENTORY</Badge>
      </div>

      {msg && (
        <div
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-semibold text-slate-800">No developer projects published yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Registered developers can publish projects and unit inventory through the Developer Portal.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {projects.map((p) => (
            <Card key={p.id}>
              <CardHeader className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="emerald">{p.city}</Badge>
                    <Badge variant={p.nocStatus === "APPROVED" ? "blue" : "gold"}>
                      NOC: {p.nocStatus} {p.nocNumber ? `(${p.nocNumber})` : ""}
                    </Badge>
                  </div>
                  <CardTitle className="mt-2 text-xl">{p.name}</CardTitle>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {p.organization.name} &bull; {p.locality} &bull; Possession: {p.possessionDate ?? "TBD"}
                  </p>
                </div>
                <div className="text-end">
                  <p className="font-display text-lg font-bold text-[#0B4F3E]">
                    PKR {(p.minPriceRupees / 1_000_000).toFixed(1)}M – {(p.maxPriceRupees / 1_000_000).toFixed(1)}M
                  </p>
                  <p className="text-xs text-slate-600">
                    {p.unitCounts.available} Available / {p.unitCounts.total} Total Units
                  </p>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-700">{p.description}</p>

                {p.updates[0] && (
                  <div className="rounded-lg bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-800">
                      <span>Construction Update: {p.updates[0].title}</span>
                      <span>{p.updates[0].progressPct}% Complete</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-[#0B4F3E]"
                        style={{ width: `${p.updates[0].progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {p.phases[0]?.buildings[0]?.floors.map((fl) => (
                  <div key={fl.id} className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {p.phases[0]?.name} &bull; {p.phases[0]?.buildings[0]?.name} &bull; {fl.label}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {fl.units.map((u) => {
                        const priceLakhs = (Number(u.pricePaisa) / 100 / 100_000).toFixed(1);
                        return (
                          <div
                            key={u.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">
                                {u.unitCode} ({u.unitType})
                              </p>
                              <p className="text-slate-600">
                                {u.areaSqFt} sq ft &bull; PKR {priceLakhs} Lakh
                              </p>
                            </div>
                            {u.status === "AVAILABLE" ? (
                              <Button size="sm" onClick={() => reserveUnit(u.id, u.unitCode)}>
                                Reserve
                              </Button>
                            ) : (
                              <Badge variant={u.status === "RESERVED" ? "gold" : "slate"}>
                                {u.status === "RESERVED" ? (
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                )}
                                {u.status}
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
