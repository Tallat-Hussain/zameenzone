"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export default function SocietyPortalPage() {
  const [societies, setSocieties] = useState<Array<{ id: string; name: string; city: string; gisVersion: string; _count: { plots: number } }>>([]);
  const [societyId, setSocietyId] = useState("");
  const [format, setFormat] = useState<"GEOJSON" | "KML">("GEOJSON");
  const [version, setVersion] = useState("1.1");
  const [source, setSource] = useState("Society Survey Team");
  const [rawData, setRawData] = useState(
    JSON.stringify({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { plotNumber: "C-201", plotType: "RESIDENTIAL", areaSqFt: 2250 },
          geometry: {
            type: "Polygon",
            coordinates: [[[73.13, 30.675], [73.1304, 30.675], [73.1304, 30.6753], [73.13, 30.6753], [73.13, 30.675]]],
          },
        },
      ],
    }, null, 2),
  );
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/v1/societies");
    const json = await res.json();
    if (json.success) {
      setSocieties(json.data);
      if (json.data[0]) setSocietyId(json.data[0].id);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function importLayer(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/societies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ societyId, format, version, source, layoutStatus: "APPROVED", rawData }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Sign in with a Housing Society Representative account to upload GIS layers.");
      return;
    }
    setMsg(`Imported ${json.data.importedCount} plot(s). Overlaps detected: ${json.data.overlapCount}.`);
    load();
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Housing Society GIS Portal</h1>
      <p className="mt-1 text-sm text-slate-600">Upload versioned GeoJSON or KML plot layers with automatic Turf.js overlap detection.</p>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Import GIS Layer</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={importLayer} className="space-y-3">
              <Select value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
                {societies.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s._count.plots} plots)</option>
                ))}
              </Select>
              <div className="grid grid-cols-2 gap-2">
                <Select value={format} onChange={(e) => setFormat(e.target.value as "GEOJSON" | "KML")}>
                  <option value="GEOJSON">GeoJSON</option>
                  <option value="KML">KML</option>
                </Select>
                <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="Version" />
              </div>
              <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Source" />
              <textarea
                value={rawData}
                onChange={(e) => setRawData(e.target.value)}
                className="h-44 w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
              />
              {msg && <p className="text-xs text-[#0B4F3E]">{msg}</p>}
              <Button type="submit" className="w-full">Import &amp; Check Overlaps</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Registered Societies</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {societies.map((s) => (
              <div key={s.id} className="rounded border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">{s.name}</p>
                <p className="text-slate-600">{s.city} &bull; v{s.gisVersion} &bull; {s._count.plots} plots</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
