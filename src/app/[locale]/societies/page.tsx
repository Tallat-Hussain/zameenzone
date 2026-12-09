import Link from "next/link";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function SocietiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const societies = await db.society.findMany({
    include: {
      phases: { include: { blocks: true } },
      _count: { select: { plots: true, listings: true } },
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Housing Societies Directory</h1>
          <p className="text-sm text-slate-600">
            Housing societies registered via the Society Portal with NOC status, development progress, transfer procedures, and GIS plot layers.
          </p>
        </div>
        <Link
          href={`/${locale}/plot-finder`}
          className="rounded-lg bg-[#0B4F3E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#083B2E]"
        >
          Open Plot Finder
        </Link>
      </div>

      {societies.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-semibold text-slate-800">No housing societies mapped yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Society representatives can register societies and import GeoJSON/KML plot layers in the Society Portal.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {societies.map((s) => (
          <Card key={s.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="emerald">{s.city}</Badge>
                <Badge variant={s.nocStatus === "APPROVED" ? "blue" : "gold"}>
                  NOC: {s.nocStatus}
                </Badge>
                <Badge variant="slate">{s._count.plots} Mapped Plots</Badge>
              </div>
              <CardTitle className="mt-2">{s.name}</CardTitle>
              <p className="text-xs text-slate-500">{s.authorityName} &bull; Ref: {s.nocReference}</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-700">
              <p>{s.description}</p>
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span>Development Progress</span>
                  <span>{s.developmentPct}%</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full bg-[#0B4F3E]" style={{ width: `${s.developmentPct}%` }} />
                </div>
              </div>
              <p className="text-xs text-slate-600"><strong>Charges:</strong> {s.chargesInfo}</p>
              <p className="text-xs text-slate-600"><strong>Transfer:</strong> {s.transferProcedure}</p>
              <p className="text-[11px] text-slate-500">
                GIS Source: {s.gisSource} (v{s.gisVersion}) &bull; Informational map only.
              </p>
            </CardContent>
          </Card>
        ))}
        </div>
      )}
    </div>
  );
}
