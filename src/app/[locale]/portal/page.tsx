import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function PortalHubPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const p = `/${locale}/portal`;

  const portals = [
    { href: `${p}/agent`, title: "Agent & Agency Portal + CRM", desc: "Manage listings, CRM lead pipeline, employees, branches, packages & billing." },
    { href: `${p}/developer`, title: "Developer & Inventory Portal", desc: "Create projects, manage unit inventory, and inspect unit reservations." },
    { href: `${p}/society`, title: "Housing Society Portal", desc: "Create societies and import GeoJSON/KML masterplan layers with overlap checks." },
    { href: `${p}/tenancy`, title: "Property & Tenancy Management", desc: "Track landlord portfolios, tenancies, rent schedules, maintenance & deposits." },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">ZAMEENZONE Partner &amp; Owner Portals</h1>
      <p className="mt-1 text-sm text-slate-600">
        Dedicated workspaces for agencies, developers, housing societies, and landlords with strict organization isolation.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {portals.map((item) => (
          <Link key={item.href} href={item.href} className="block">
            <Card className="h-full transition-shadow hover:shadow-md hover:border-[#0B4F3E]">
              <CardHeader><CardTitle>{item.title}</CardTitle></CardHeader>
              <CardContent className="text-xs text-slate-600">{item.desc}</CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
