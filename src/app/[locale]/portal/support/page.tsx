"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface Ticket {
  id: string;
  ticketCode: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  slaDueAt: string;
  requester: { fullName: string; email: string };
  messages: Array<{ id: string; body: string }>;
}

export default function SupportPortalPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  async function load() {
    const res = await fetch("/api/v1/support/tickets");
    if (res.ok) setTickets((await res.json()).data ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function updateTicket(ticketId: string, status?: string) {
    await fetch("/api/v1/support/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId, status, replyBody: replyMap[ticketId] }),
    });
    setReplyMap((p) => ({ ...p, [ticketId]: "" }));
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Support Desk &amp; SLA Queue</h1>
      <p className="mt-1 text-sm text-slate-600">Manage customer complaints, escalations, and SLA targets.</p>

      <div className="mt-6 space-y-4">
        {tickets.length === 0 ? (
          <Card><CardContent className="py-8 text-sm text-slate-500">Sign in with a Support Officer account (MFA required) to manage support tickets.</CardContent></Card>
        ) : (
          tickets.map((t) => (
            <Card key={t.id}>
              <CardHeader className="flex flex-row items-center justify-between py-3">
                <div>
                  <span className="font-mono text-xs font-bold text-[#0B4F3E]">{t.ticketCode}</span>
                  <CardTitle className="text-base">{t.subject}</CardTitle>
                  <p className="text-xs text-slate-500">From: {t.requester.fullName} ({t.requester.email})</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="gold">{t.priority}</Badge>
                  <Badge variant="emerald">{t.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="text-slate-500">SLA Due: {new Date(t.slaDueAt).toLocaleString()}</p>
                <div className="space-y-1">
                  {t.messages.map((m) => (
                    <p key={m.id} className="rounded bg-slate-50 p-2 text-slate-700">{m.body}</p>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    className="flex-1"
                    value={replyMap[t.id] ?? ""}
                    onChange={(e) => setReplyMap((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder="Reply to customer..."
                  />
                  <Button size="sm" onClick={() => updateTicket(t.id, "IN_PROGRESS")}>Send Reply</Button>
                  <Button size="sm" variant="outline" onClick={() => updateTicket(t.id, "ESCALATED")}>Escalate</Button>
                  <Button size="sm" variant="secondary" onClick={() => updateTicket(t.id, "RESOLVED")}>Resolve</Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
