"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AnalyticsData {
  indices: Array<{ city: string; year: number; indexValue: number; sampleSize: number }>;
  cityStats: Array<{
    city: string;
    sampleSize: number;
    suppressed: boolean;
    avgPricePerSqFt: number | null;
    avgMonthlyRent: number | null;
    estimatedYieldPct: number | null;
    note: string;
  }>;
  methodology: string;
  isDemoNotice: string;
}

export default function InvestAnalyticsPage() {
  const locale = useLocale();
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    fetch("/api/v1/analytics/prices")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j.data);
      });
  }, []);

  const chartRows: Array<Record<string, number | string>> = [];
  if (data) {
    const years = Array.from(new Set(data.indices.map((i) => i.year))).sort();
    for (const y of years) {
      const row: Record<string, number | string> = { year: String(y) };
      for (const item of data.indices.filter((i) => i.year === y)) {
        row[item.city] = item.indexValue;
      }
      chartRows.push(row);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="gold">DEMO / ILLUSTRATIVE DATA</Badge>
            <Badge variant="slate">Base 2021 = 100</Badge>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
            Market Analytics &amp; Investment Intelligence
          </h1>
          <p className="text-sm text-slate-600">{data?.isDemoNotice}</p>
        </div>
        <Link
          href={`/${locale}/tools/valuation`}
          className="rounded-lg bg-[#0B4F3E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#083B2E]"
        >
          Open AI Valuation (AVM)
        </Link>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>City Asking Price Index (2021–2026 Illustrative Series)</CardTitle>
        </CardHeader>
        <CardContent className="h-80">
          {chartRows.length === 0 ? (
            <div className="h-full animate-pulse rounded bg-slate-100" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year" />
                <YAxis domain={[90, 200]} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="Lahore" stroke="#0B4F3E" strokeWidth={2.5} />
                <Line type="monotone" dataKey="Islamabad" stroke="#C4872C" strokeWidth={2.5} />
                <Line type="monotone" dataKey="Karachi" stroke="#0284C7" strokeWidth={2.5} />
                <Line type="monotone" dataKey="Sahiwal" stroke="#7C3AED" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {data?.cityStats.map((c) => (
          <Card key={c.city}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{c.city}</CardTitle>
              <Badge variant="slate">n = {c.sampleSize}</Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {c.suppressed ? (
                <p className="rounded bg-amber-50 p-2.5 text-xs text-amber-900">{c.note}</p>
              ) : (
                <>
                  <p>
                    Avg Asking Price/sq ft:{" "}
                    <strong className="text-[#0B4F3E]">PKR {c.avgPricePerSqFt?.toLocaleString()}</strong>
                  </p>
                  <p>
                    Avg Monthly Rent:{" "}
                    <strong>{c.avgMonthlyRent ? `PKR ${c.avgMonthlyRent.toLocaleString()}` : "N/A"}</strong>
                  </p>
                  <p>
                    Indicative Gross Yield:{" "}
                    <strong>{c.estimatedYieldPct !== null ? `${c.estimatedYieldPct}%` : "N/A"}</strong>
                  </p>
                  <p className="text-[11px] text-slate-500">{c.note}</p>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {data && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <strong>Methodology:</strong> {data.methodology}
        </div>
      )}
    </div>
  );
}
