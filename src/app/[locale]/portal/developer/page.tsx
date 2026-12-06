"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface ProjectUnitRow {
  id: string;
  unitCode: string;
  unitType: string;
  areaSqFt: number;
  status: string;
}

interface ProjectRow {
  id: string;
  name: string;
  city: string;
  nocStatus: string;
  unitCounts: { total: number; available: number; reserved: number };
  phases: Array<{
    id: string;
    buildings: Array<{
      id: string;
      floors: Array<{ id: string; units: ProjectUnitRow[] }>;
    }>;
  }>;
}

export default function DeveloperPortalPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [orgId, setOrgId] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Sahiwal");
  const [locality, setLocality] = useState("Canal View");
  const [description, setDescription] = useState("");
  const [minPrice, setMinPrice] = useState("9500000");
  const [maxPrice, setMaxPrice] = useState("22000000");

  // Add unit state
  const [unitProjectId, setUnitProjectId] = useState("");
  const [unitCode, setUnitCode] = useState("");
  const [unitType, setUnitType] = useState("APARTMENT");
  const [unitArea, setUnitArea] = useState("1350");
  const [unitPrice, setUnitPrice] = useState("14500000");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sessRes = await fetch("/api/v1/auth/session");
    const sess = sessRes.ok ? await sessRes.json() : null;
    if (sess?.data?.authenticated) {
      const meRes = await fetch("/api/v1/users/me");
      if (meRes.ok) {
        const me = (await meRes.json()).data;
        const devOrg = me.roles.find((r: { role: string; organizationId: string | null }) => r.role === "DEVELOPER")?.organizationId;
        if (devOrg) setOrgId(devOrg);
      }
    }
    const projRes = await fetch("/api/v1/projects");
    if (projRes.ok) {
      const list = (await projRes.json()).data ?? [];
      setProjects(list);
      if (list[0] && !unitProjectId) setUnitProjectId(list[0].id);
    }
  }, [unitProjectId]);

  useEffect(() => {
    load();
  }, [load]);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationId: orgId,
        name,
        city,
        locality,
        description,
        minPriceRupees: Number(minPrice),
        maxPriceRupees: Number(maxPrice),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Sign in with a Developer account to create projects.");
      return;
    }
    setName("");
    setDescription("");
    setMsg("Project created with initial Phase > Tower > Floor > Units!");
    load();
  }

  async function addUnit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "ADD_UNIT",
        projectId: unitProjectId,
        unitCode,
        unitType,
        areaSqFt: Number(unitArea),
        priceRupees: Number(unitPrice),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Failed to add project unit");
      return;
    }
    setUnitCode("");
    setMsg(`Unit ${json.data.unitCode} added to inventory.`);
    load();
  }

  async function releaseUnit(unitId: string) {
    const res = await fetch("/api/v1/projects/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RELEASE", unitId }),
    });
    const json = await res.json();
    setMsg(res.ok ? "Reservation released back to AVAILABLE." : json.error?.message || "Release failed");
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Developer Portal</h1>
      <p className="mt-1 text-sm text-slate-600">Create projects, add inventory units, and manage active reservations.</p>

      {msg && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
          {msg}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-4">
          <Card className="h-fit">
            <CardHeader><CardTitle>New Developer Project</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={createProject} className="space-y-3">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Project Name" required />
                <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" required />
                <Input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="Locality" required />
                <div className="grid grid-cols-2 gap-2">
                  <Input type="number" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="Min PKR" required />
                  <Input type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max PKR" required />
                </div>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Project overview..." required />
                <Button type="submit" className="w-full" disabled={!orgId}>
                  {orgId ? "Publish Project" : "Developer Account Required"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {projects.length > 0 && orgId && (
            <Card>
              <CardHeader><CardTitle>Add Unit to Project</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={addUnit} className="space-y-3 text-xs">
                  <Select value={unitProjectId} onChange={(e) => setUnitProjectId(e.target.value)}>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </Select>
                  <Input value={unitCode} onChange={(e) => setUnitCode(e.target.value)} placeholder="Unit Code (e.g. A-204)" required />
                  <Select value={unitType} onChange={(e) => setUnitType(e.target.value)}>
                    <option value="APARTMENT">Apartment</option>
                    <option value="SHOP">Shop</option>
                    <option value="OFFICE">Office</option>
                    <option value="PENTHOUSE">Penthouse</option>
                    <option value="PLOT">Plot</option>
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="number" value={unitArea} onChange={(e) => setUnitArea(e.target.value)} placeholder="Sq Ft" required />
                    <Input type="number" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="Price PKR" required />
                  </div>
                  <Button type="submit" variant="outline" className="w-full">Add Unit</Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-3 lg:col-span-2">
          {projects.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-sm text-slate-500">
                No developer projects created yet.
              </CardContent>
            </Card>
          ) : (
            projects.map((p) => {
              const allUnits = p.phases.flatMap((ph) =>
                ph.buildings.flatMap((b) => b.floors.flatMap((f) => f.units)),
              );
              return (
                <Card key={p.id}>
                  <CardContent className="space-y-3 py-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-600">
                          {p.city} &bull; {p.unitCounts.available} available / {p.unitCounts.reserved} reserved / {p.unitCounts.total} total
                        </p>
                      </div>
                      <Badge variant="blue">NOC: {p.nocStatus}</Badge>
                    </div>
                    {allUnits.length > 0 && (
                      <div className="grid gap-2 sm:grid-cols-2 text-xs">
                        {allUnits.map((u) => (
                          <div key={u.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                            <span>
                              <strong>{u.unitCode}</strong> ({u.unitType}) &bull; {u.areaSqFt} sq ft
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Badge variant={u.status === "AVAILABLE" ? "emerald" : "gold"}>{u.status}</Badge>
                              {u.status === "RESERVED" && orgId && (
                                <Button size="sm" variant="outline" onClick={() => releaseUnit(u.id)}>
                                  Release
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
