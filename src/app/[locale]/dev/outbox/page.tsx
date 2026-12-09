import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatKarachiDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function DevOutboxPage() {
  const env = getEnv();
  if (env.NODE_ENV !== "development" || !env.ENABLE_DEV_OUTBOX) {
    notFound();
  }

  const messages = await db.outboxMessage.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Local Development Outbox Viewer
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Available only when NODE_ENV=development and ENABLE_DEV_OUTBOX=true.
          </p>
        </div>
        <Badge variant="gold">DEV ONLY</Badge>
      </div>

      {messages.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No messages in development outbox yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {messages.map((msg) => (
            <Card key={msg.id}>
              <CardHeader className="flex flex-row items-center justify-between py-3">
                <div className="flex items-center gap-2">
                  <Badge variant={msg.channel === "EMAIL" ? "blue" : "emerald"}>{msg.channel}</Badge>
                  <CardTitle className="text-sm">{msg.recipient}</CardTitle>
                </div>
                <span className="text-xs text-slate-500">{formatKarachiDateTime(msg.createdAt)}</span>
              </CardHeader>
              <CardContent className="py-3 text-sm">
                {msg.subject && <p className="font-semibold text-slate-800">{msg.subject}</p>}
                <pre className="mt-1 whitespace-pre-wrap font-sans text-slate-700">{msg.body}</pre>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
