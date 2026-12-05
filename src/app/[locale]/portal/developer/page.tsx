"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function DeveloperPortalPage() {
  const [projects, setProjects] = useState<Array<{ id: string; name: string; city: string; nocStatus: string; unitCounts: { total: number; available: number; reserved: number } }>>([]);
  const [orgId, setOrgId] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Sahiwal");
  const [locality, setLocality] = useState("Canal View");
  const [description, setDescription] = useState("");
  const [minPrice, setMinPrice] = useState("9500000");
  const [maxPrice, setMaxPrice] = useState("22000000");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [meRes, projRes] = await Promise.all([fetch("/api/v1/users/me"), fetch("/api/v1/projects")]);
    if (meRes.ok) {
      const me = (await meRes.json()).data;
      const devOrg = me.roles.find((r: { role: string; organizationId: string | null }) => r.role === "DEVELOPER")?.organizationId;
      if (devOrg) setOrgId(devOrg);
    }
    if (projRes.ok) setProjects((await projRes.json()).data);
  }, []);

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
      setMsg(json.error?.message || "Sign in as developer@zameenzone.pk to create projects.");
      return;
    }
    setName("");
    setDescription("");
    setMsg("Project created with initial Phase > Tower > Floor > Units!");
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Developer Portal</h1>
      <p className="mt-1 text-sm text-slate-600">Create projects, manage unit inventory, and monitor reservations.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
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
              {msg && <p className="text-xs text-[#0B4F3E]">{msg}</p>}
              <Button type="submit" className="w-full" disabled={!orgId}>
                {orgId ? "Publish Project" : "Developer Account Required"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3 lg:col-span-2">
          {projects.map((p) => (
            <Card key={p.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-600">
                    {p.city} &bull; {p.unitCounts.available} available / {p.unitCounts.reserved} reserved / {p.unitCounts.total} total
                  </p>
                </div>
                <Badge variant="blue">NOC: {p.nocStatus}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
