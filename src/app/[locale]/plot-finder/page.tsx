"use client";

import { useEffect, useState, useCallback } from "react";
import { useLocale } from "next-intl";
import { MapSearchClient, MapMarkerItem } from "@/components/gis/MapSearchClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface SocietyOption {
  id: string;
  name: string;
  city: string;
  nocStatus: string;
  latitude: number;
  longitude: number;
  gisSource: string;
  gisVersion: string;
  gisUpdatedAt: string;
}

interface PlotItem {
  id: string;
  plotNumber: string;
  plotType: string;
  areaSqFt: number;
  dimensions: string | null;
  layoutStatus: string;
  availability: string;
  latitude: number;
  longitude: number;
  source: string;
  version: string;
  updatedAt: string;
  society: { name: string; city: string };
}

const DEFAULT_SAHIWAL_POLYGON = JSON.stringify({
  type: "Polygon",
  coordinates: [
    [
      [73.08, 30.64],
      [73.15, 30.64],
      [73.15, 30.7],
      [73.08, 30.7],
      [73.08, 30.64],
    ],
  ],
});

export default function PlotFinderPage() {
  const locale = useLocale();
  const [mode, setMode] = useState<"PLOTS" | "RADIUS" | "POLYGON">("PLOTS");
  const [societies, setSocieties] = useState<SocietyOption[]>([]);
  const [societyId, setSocietyId] = useState("");
  const [plotNumber, setPlotNumber] = useState("");
  const [plots, setPlots] = useState<PlotItem[]>([]);
  const [radiusKm, setRadiusKm] = useState("10");
  const [polygonText, setPolygonText] = useState(DEFAULT_SAHIWAL_POLYGON);
  const [spatialListings, setSpatialListings] = useState<
    Array<{
      id: string;
      listingId: string;
      title: string;
      priceFormatted: string;
      location: { latitude: number | null; longitude: number | null; city: string };
    }>
  >([]);
  const [heatmap, setHeatmap] = useState<
    Array<{ label: string; avgPricePerSqFt: number; sampleSize: number }>
  >([]);

  const loadSocieties = useCallback(async () => {
    const res = await fetch("/api/v1/societies");
    const json = await res.json();
    if (json.success && json.data.length > 0) {
      setSocieties(json.data);
      setSocietyId(json.data[0].id);
    }
  }, []);

  const loadPlots = useCallback(async (targetSocietyId: string, qPlot: string) => {
    const qs = new URLSearchParams();
    if (targetSocietyId) qs.set("societyId", targetSocietyId);
    if (qPlot) qs.set("plotNumber", qPlot);
    const res = await fetch(`/api/v1/plots?${qs.toString()}`);
    const json = await res.json();
    if (json.success) setPlots(json.data);
  }, []);

  const runSpatialSearch = useCallback(async (searchMode: "RADIUS" | "POLYGON") => {
    const qs = new URLSearchParams();
    if (searchMode === "RADIUS") {
      qs.set("lat", "30.6682");
      qs.set("lng", "73.1114");
      qs.set("radiusKm", radiusKm);
    } else {
      qs.set("polygon", polygonText);
    }
    const res = await fetch(`/api/v1/maps/properties?${qs.toString()}`);
    const json = await res.json();
    if (json.success) {
      setSpatialListings(json.data.items);
      setHeatmap(json.data.heatmap);
    }
  }, [radiusKm, polygonText]);

  useEffect(() => {
    loadSocieties();
  }, [loadSocieties]);

  useEffect(() => {
    if (societyId) loadPlots(societyId, plotNumber);
  }, [societyId, plotNumber, loadPlots]);

  const activeSociety = societies.find((s) => s.id === societyId);

  const markers: MapMarkerItem[] =
    mode === "PLOTS"
      ? plots.map((p) => ({
          id: p.id,
          label: `Plot ${p.plotNumber} (${p.plotType})`,
          subLabel: `${p.areaSqFt} sq ft • ${p.layoutStatus} • ${p.availability}`,
          lat: p.latitude,
          lng: p.longitude,
          color: p.plotType === "COMMERCIAL" ? "#C4872C" : "#0B4F3E",
        }))
      : spatialListings
          .filter((l) => l.location.latitude && l.location.longitude)
          .map((l) => ({
            id: l.id,
            label: l.title,
            subLabel: l.priceFormatted,
            lat: l.location.latitude!,
            lng: l.location.longitude!,
            href: `/${locale}/listings/${l.id}`,
          }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            GIS Plot Finder &amp; Spatial Property Search
          </h1>
          <p className="text-sm text-slate-600">
            Explore mapped housing societies, plot polygons, radius search, GeoJSON polygon filtering, and price heatmaps.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(["PLOTS", "RADIUS", "POLYGON"] as const).map((m) => (
            <Button
              key={m}
              size="sm"
              variant={mode === m ? "primary" : "outline"}
              onClick={() => {
                setMode(m);
                if (m !== "PLOTS") runSpatialSearch(m);
              }}
            >
              {m === "PLOTS" ? "Plot Finder" : m === "RADIUS" ? "Radius Search" : "Polygon Search"}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4">
          {mode === "PLOTS" ? (
            <Card>
              <CardHeader><CardTitle>Society &amp; Plot Lookup</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Select value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </Select>
                <Input
                  value={plotNumber}
                  onChange={(e) => setPlotNumber(e.target.value)}
                  placeholder="Filter by plot number (e.g. A-101)"
                />
                {activeSociety && (
                  <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                    <p><strong>NOC Status:</strong> {activeSociety.nocStatus}</p>
                    <p><strong>GIS Source:</strong> {activeSociety.gisSource}</p>
                    <p><strong>Version:</strong> {activeSociety.gisVersion}</p>
                    <p><strong>Updated:</strong> {new Date(activeSociety.gisUpdatedAt).toDateString()}</p>
                  </div>
                )}
                <div className="max-h-72 space-y-2 overflow-y-auto pt-2">
                  {plots.slice(0, 25).map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">Plot {p.plotNumber}</p>
                        <p className="text-slate-600">{p.plotType} &bull; {p.areaSqFt} sq ft ({p.dimensions})</p>
                      </div>
                      <Badge variant={p.layoutStatus === "APPROVED" ? "emerald" : "gold"}>
                        {p.layoutStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : mode === "RADIUS" ? (
            <Card>
              <CardHeader><CardTitle>Sahiwal Radius Search</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <label className="block text-xs font-medium text-slate-600">Radius (km) around Sahiwal Center</label>
                <Input type="number" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} min={1} max={100} />
                <Button className="w-full" onClick={() => runSpatialSearch("RADIUS")}>
                  Search Within {radiusKm} km
                </Button>
                <p className="text-xs text-slate-600">{spatialListings.length} matching listings found.</p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader><CardTitle>GeoJSON Polygon Search</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <label className="block text-xs font-medium text-slate-600">Polygon GeoJSON</label>
                <textarea
                  value={polygonText}
                  onChange={(e) => setPolygonText(e.target.value)}
                  className="h-36 w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
                />
                <Button className="w-full" onClick={() => runSpatialSearch("POLYGON")}>
                  Run Polygon Search
                </Button>
                <p className="text-xs text-slate-600">{spatialListings.length} matching listings inside polygon.</p>
              </CardContent>
            </Card>
          )}

          {heatmap.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Locality Price Heatmap (Asking PKR/sq.ft)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {heatmap.slice(0, 8).map((h) => (
                  <div key={h.label} className="flex items-center justify-between border-b border-slate-100 pb-1">
                    <span className="truncate text-slate-700">{h.label}</span>
                    <span className="font-semibold text-[#0B4F3E]">
                      PKR {h.avgPricePerSqFt.toLocaleString()}/sq ft (n={h.sampleSize})
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-2">
          <MapSearchClient
            centerLat={activeSociety?.latitude ?? 30.6682}
            centerLng={activeSociety?.longitude ?? 73.1114}
            zoom={mode === "PLOTS" ? 15 : 12}
            markers={markers}
            polygonGeoJson={mode === "POLYGON" ? polygonText : null}
            heightClass="h-[540px]"
          />
        </div>
      </div>
    </div>
  );
}
