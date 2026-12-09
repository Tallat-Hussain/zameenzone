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
  hasEnoughData: boolean;
  minSampleSize: number;
  indices: Array<{ city: string; period: string; avgPricePerSqFt: number; sampleSize: number }>;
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
  emptyMessage: string | null;
}

const LINE_COLORS = ["#0B4F3E", "#C4872C", "#0284C7", "#7C3AED", "#0F766E"];

export default function InvestAnalyticsPage() {
  const locale = useLocale();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/analytics/prices")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const citiesInSeries = Array.from(new Set(data?.indices.map((i) => i.city) ?? []));
  const chartRows: Array<Record<string, number | string>> = [];
  if (data && data.indices.length > 0) {
    const periods = Array.from(new Set(data.indices.map((i) => i.period))).sort();
    for (const p of periods) {
      const row: Record<string, number | string> = { period: p };
      for (const item of data.indices.filter((i) => i.period === p)) {
        row[item.city] = item.avgPricePerSqFt;
      }
      chartRows.push(row);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="emerald">LIVE LISTINGS DATA</Badge>
            <Badge variant="slate">Minimum n = {data?.minSampleSize ?? 3}</Badge>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
            Market Analytics &amp; Investment Intelligence
          </h1>
          <p className="text-sm text-slate-600">
            Real asking price averages and yields computed from verified active listings.
          </p>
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
          <CardTitle>City Asking Price / Sq Ft Trend</CardTitle>
        </CardHeader>
        <CardContent className="h-80">
          {loading ? (
            <div className="h-full animate-pulse rounded bg-slate-100" />
          ) : !data?.hasEnoughData || chartRows.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-6 text-center">
              <p className="text-sm font-semibold text-slate-800">Not enough data yet</p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                {data?.emptyMessage ??
                  "Price trend charts appear automatically once active published listings meet the minimum sample threshold."}
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" />
                <YAxis />
                <Tooltip />
                <Legend />
                {citiesInSeries.map((c, idx) => (
                  <Line
                    key={c}
                    type="monotone"
                    dataKey={c}
                    stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                    strokeWidth={2.5}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {data && data.cityStats.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-semibold text-slate-800">Not enough data yet</p>
            <p className="mt-1 text-xs text-slate-500">
              No active published listings are available to compute city statistics yet.
            </p>
          </CardContent>
        </Card>
      ) : (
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
                      <strong>{c.avgMonthlyRent ? `PKR ${c.avgMonthlyRent.toLocaleString()}` : "Not enough data"}</strong>
                    </p>
                    <p>
                      Indicative Gross Yield:{" "}
                      <strong>{c.estimatedYieldPct !== null ? `${c.estimatedYieldPct}%` : "Not enough data"}</strong>
                    </p>
                    <p className="text-[11px] text-slate-500">{c.note}</p>
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {data && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <strong>Methodology:</strong> {data.methodology}
        </div>
      )}
    </div>
  );
}
