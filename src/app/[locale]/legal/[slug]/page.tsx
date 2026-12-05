import { db } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await db.cmsContent.findUnique({ where: { slug } });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Card>
        <CardHeader>
          <Badge variant="gold">DRAFT — REQUIRES LEGAL REVIEW</Badge>
          <CardTitle className="mt-2 text-2xl">
            {page?.title ?? `${slug.toUpperCase()} Policy (DRAFT — Requires Legal Review)`}
          </CardTitle>
        </CardHeader>
        <CardContent className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {page?.body ??
            "DRAFT — REQUIRES LEGAL REVIEW BEFORE PRODUCTION LAUNCH.\n\nThis placeholder legal policy covers acceptable use, cookie disclosures, privacy rights, and dispute handling for the ZAMEENZONE sandbox platform."}
        </CardContent>
      </Card>
    </div>
  );
}
