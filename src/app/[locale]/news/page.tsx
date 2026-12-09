import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function NewsPage() {
  const articles = await db.cmsContent.findMany({
    where: { status: "PUBLISHED", type: { in: ["NEWS", "BLOG", "AREA_GUIDE", "INVEST_GUIDE", "FAQ"] } },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">
        Market News, Area Guides &amp; FAQs
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Editorial articles, neighborhood guides, and platform FAQs managed via the ZAMEENZONE CMS.
      </p>

      <div className="mt-6 space-y-4">
        {articles.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No published news or area guides yet.
            </CardContent>
          </Card>
        ) : (
          articles.map((a) => (
            <Card key={a.id}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Badge variant="emerald">{a.type.replace(/_/g, " ")}</Badge>
                  <span className="text-xs text-slate-500">{a.updatedAt.toDateString()}</span>
                </div>
                <CardTitle className="mt-1 text-lg">{a.title}</CardTitle>
                {a.titleUr && <p className="text-sm text-slate-600" dir="rtl">{a.titleUr}</p>}
              </CardHeader>
              <CardContent className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {a.body}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
