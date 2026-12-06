"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

interface SocietyRow {
  id: string;
  name: string;
  city: string;
  nocStatus: string;
  gisVersion: string;
  _count: { plots: number; listings: number };
}

export default function SocietyPortalPage() {
  const [societies, setSocieties] = useState<SocietyRow[]>([]);
  const [societyId, setSocietyId] = useState("");
  const [format, setFormat] = useState<"GEOJSON" | "KML">("GEOJSON");
  const [version, setVersion] = useState("1.1");
  const [source, setSource] = useState("Society Survey Team");
  const [rawData, setRawData] = useState(
    JSON.stringify(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { plotNumber: "C-201", plotType: "RESIDENTIAL", areaSqFt: 2250 },
            geometry: {
              type: "Polygon",
              coordinates: [
                [
                  [73.13, 30.675],
                  [73.1304, 30.675],
                  [73.1304, 30.6753],
                  [73.13, 30.6753],
                  [73.13, 30.675],
                ],
              ],
            },
          },
        ],
      },
      null,
      2,
    ),
  );

  // Create Society state
  const [socName, setSocName] = useState("");
  const [socCity, setSocCity] = useState("Sahiwal");
  const [socAuthority, setSocAuthority] = useState("Sahiwal Dev Authority");
  const [socNocStatus, setSocNocStatus] = useState<"APPROVED" | "UNDER_PROCESS" | "PROPOSED">("APPROVED");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/v1/societies");
    const json = await res.json();
    if (json.success) {
      setSocieties(json.data);
      if (json.data[0] && !societyId) setSocietyId(json.data[0].id);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createSocietyRecord(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/societies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "CREATE_SOCIETY",
        name: socName,
        city: socCity,
        province: "Punjab",
        authorityName: socAuthority,
        nocStatus: socNocStatus,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Sign in as a Society Representative or Admin to register a society.");
      return;
    }
    setSocName("");
    setSocietyId(json.data.id);
    setMsg(`Society "${json.data.name}" registered with Phase 1 > Block A.`);
    load();
  }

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
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Housing Society GIS Portal</h1>
      <p className="mt-1 text-sm text-slate-600">
        Register housing societies and upload versioned GeoJSON or KML plot layers with automatic overlap detection.
      </p>

      {msg && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
          {msg}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader><CardTitle>Register New Society</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={createSocietyRecord} className="space-y-3 text-xs">
              <Input value={socName} onChange={(e) => setSocName(e.target.value)} placeholder="Society Name" required />
              <Input value={socCity} onChange={(e) => setSocCity(e.target.value)} placeholder="City" required />
              <Input value={socAuthority} onChange={(e) => setSocAuthority(e.target.value)} placeholder="Approval Authority (e.g. LDA, SDA)" />
              <Select value={socNocStatus} onChange={(e) => setSocNocStatus(e.target.value as "APPROVED" | "UNDER_PROCESS" | "PROPOSED")}>
                <option value="APPROVED">NOC Approved</option>
                <option value="UNDER_PROCESS">NOC Under Process</option>
                <option value="PROPOSED">Proposed Layout</option>
              </Select>
              <Button type="submit" className="w-full">Register Society</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader><CardTitle>Import GIS Layer</CardTitle></CardHeader>
          <CardContent>
            {societies.length === 0 ? (
              <p className="text-xs text-slate-500">Register a housing society first before importing GIS plot layers.</p>
            ) : (
              <form onSubmit={importLayer} className="space-y-3">
                <Select value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s._count.plots} plots)
                    </option>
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
                  className="h-40 w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
                />
                <Button type="submit" className="w-full">Import &amp; Check Overlaps</Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader><CardTitle>Registered Societies ({societies.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {societies.length === 0 ? (
              <p className="text-slate-500">No societies registered yet.</p>
            ) : (
              societies.map((s) => (
                <div key={s.id} className="rounded border border-slate-200 p-3">
                  <p className="font-semibold text-slate-900">{s.name}</p>
                  <p className="text-slate-600">
                    {s.city} &bull; {s.nocStatus} &bull; v{s.gisVersion} &bull; {s._count.plots} plot(s)
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
