import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-900">About ZAMEENZONE</h1>
      <p className="text-sm leading-relaxed text-slate-700">
        ZAMEENZONE is an independent Pakistan real estate marketplace and property management platform engineered with transparent verification scopes, strict organization isolation, bilingual English/Urdu RTL accessibility, and GIS plot intelligence. Sahiwal serves as our inaugural pilot city alongside nationwide coverage.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Contact &amp; Support</CardTitle></CardHeader>
          <CardContent className="text-sm text-slate-700 space-y-1.5">
            <p>Pilot Operations: Canal View Road, Sahiwal, Punjab</p>
            <p>Support Desk: Use our online Help &amp; Support Portal for tracked inquiries.</p>
            <p>
              Need help?{" "}
              <Link href={`/${locale}/support`} className="font-semibold text-[#0B4F3E] hover:underline">
                Open a Support Ticket
              </Link>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Careers &amp; Compliance</CardTitle></CardHeader>
          <CardContent className="text-sm text-slate-700 space-y-1.5">
            <p>Engineering, Field Verification &amp; GIS Analyst roles open for Sahiwal &amp; Lahore.</p>
            <p>
              Review our{" "}
              <Link href={`/${locale}/legal/terms`} className="font-semibold text-[#0B4F3E] hover:underline">
                Draft Legal Policies
              </Link>.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
