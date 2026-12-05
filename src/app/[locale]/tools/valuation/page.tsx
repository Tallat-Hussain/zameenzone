"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface ValuationResponse {
  status: "COMPLETED" | "INSUFFICIENT_DATA";
  estimateFormatted: string | null;
  rangeFormatted: string | null;
  comparablesCount: number;
  modelVersion: string;
  generatedAt: string;
  factors: string[];
  disclaimer: string;
}

export default function ValuationPage() {
  const [city, setCity] = useState("Sahiwal");
  const [locality, setLocality] = useState("");
  const [subType, setSubType] = useState("HOUSE");
  const [areaValue, setAreaValue] = useState("10");
  const [areaUnit, setAreaUnit] = useState("MARLA");
  const [bedrooms, setBedrooms] = useState("5");
  const [result, setResult] = useState<ValuationResponse | null>(null);
  const [busy, setBusy] = useState(false);

  async function runValuation(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/valuations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          locality: locality || undefined,
          category: subType.includes("PLOT") ? "LAND" : "RESIDENTIAL",
          subType,
          areaValue: Number(areaValue),
          areaUnit,
          bedrooms: Number(bedrooms),
        }),
      });
      const json = await res.json();
      if (json.success) setResult(json.data);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6">
        <Badge variant="gold">AI ESTIMATE — NOT AN OFFICIAL VALUATION</Badge>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
          Automated Valuation Model (AVM)
        </h1>
        <p className="text-sm text-slate-600">
          Estimates indicative asking value from comparable active listings. Automatically returns &ldquo;insufficient data&rdquo; when comparables are sparse (TC-015).
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Property Particulars</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={runValuation} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">City</label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Sahiwal, Lahore, Quetta" required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Locality (Optional)</label>
                <Input value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Farid Town" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Property Subtype</label>
                <Select value={subType} onChange={(e) => setSubType(e.target.value)}>
                  <option value="HOUSE">House</option>
                  <option value="FLAT">Flat</option>
                  <option value="RESIDENTIAL_PLOT">Residential Plot</option>
                  <option value="COMMERCIAL_PLOT">Commercial Plot</option>
                  <option value="WAREHOUSE">Warehouse</option>
                </Select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input type="number" value={areaValue} onChange={(e) => setAreaValue(e.target.value)} min={1} />
                <Select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value)}>
                  <option value="MARLA">Marla</option>
                  <option value="KANAL">Kanal</option>
                  <option value="SQFT">Sq Ft</option>
                </Select>
                <Input type="number" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} min={0} placeholder="Beds" />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Calculating..." : "Generate AI Estimate"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Valuation Output</CardTitle></CardHeader>
          <CardContent>
            {!result ? (
              <p className="text-sm text-slate-500">Submit property particulars to compute an AVM range.</p>
            ) : result.status === "INSUFFICIENT_DATA" ? (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-bold">Insufficient Data</p>
                <p className="text-xs">{result.factors[0]}</p>
                <p className="text-[11px]">{result.disclaimer}</p>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="rounded-lg bg-emerald-50 p-4">
                  <p className="text-xs font-semibold uppercase text-emerald-800">AI Estimate (Asking Benchmark)</p>
                  <p className="font-display text-2xl font-extrabold text-[#0B4F3E]">{result.estimateFormatted}</p>
                  <p className="text-xs text-emerald-900">Uncertainty Range: {result.rangeFormatted}</p>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <p><strong>Model Version:</strong> {result.modelVersion}</p>
                  <p><strong>Generated:</strong> {new Date(result.generatedAt).toLocaleString()}</p>
                  <p><strong>Comparables Used:</strong> {result.comparablesCount}</p>
                </div>
                <ul className="list-disc ps-5 text-xs text-slate-700 space-y-1">
                  {result.factors.map((f) => <li key={f}>{f}</li>)}
                </ul>
                <p className="rounded bg-amber-50 p-2.5 text-[11px] text-amber-900">{result.disclaimer}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
