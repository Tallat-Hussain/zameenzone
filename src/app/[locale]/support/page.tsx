"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface TicketItem {
  id: string;
  ticketCode: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  slaDueAt: string;
  messages: Array<{ id: string; body: string; createdAt: string }>;
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [category, setCategory] = useState("GENERAL");
  const [priority, setPriority] = useState("MEDIUM");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  async function load() {
    const sessRes = await fetch("/api/v1/auth/session");
    if (!sessRes.ok) return;
    const sess = await sessRes.json();
    if (!sess.data?.authenticated) {
      setTickets([]);
      return;
    }
    const res = await fetch("/api/v1/support/tickets");
    if (res.ok) {
      const json = await res.json();
      if (json.success) setTickets(json.data);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/v1/support/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, priority, subject, message }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback(json.error?.message || "Please sign in to submit a support ticket.");
      return;
    }
    setSubject("");
    setMessage("");
    setFeedback(`Ticket ${json.data.ticketCode} created with SLA tracking.`);
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Help &amp; Support Desk</h1>
      <p className="mt-1 text-sm text-slate-600">Submit disputes, verification questions, payment issues, or privacy requests with SLA tracking.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader><CardTitle>Create Support Ticket</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submitTicket} className="space-y-3">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="GENERAL">General Help</option>
                <option value="LISTING">Listing / Ownership Dispute</option>
                <option value="VERIFICATION">Verification Question</option>
                <option value="PAYMENT">Billing / Payment Complaint</option>
                <option value="PRIVACY">Privacy / Data Request</option>
              </Select>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="LOW">Low (72h SLA)</option>
                <option value="MEDIUM">Medium (24h SLA)</option>
                <option value="HIGH">High (12h SLA)</option>
                <option value="URGENT">Urgent (4h SLA)</option>
              </Select>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" required />
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe your issue..." required />
              {feedback && <p className="text-xs text-[#0B4F3E]">{feedback}</p>}
              <Button type="submit" className="w-full">Submit Ticket</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3 lg:col-span-2">
          {tickets.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-sm text-slate-500">Sign in to view your support tickets, or create one on the left.</CardContent></Card>
          ) : (
            tickets.map((t) => (
              <Card key={t.id}>
                <CardContent className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0B4F3E]">{t.ticketCode}</span>
                      <Badge variant="emerald">{t.status}</Badge>
                      <Badge variant="gold">{t.priority}</Badge>
                    </div>
                    <span className="text-xs text-slate-500">SLA Due: {new Date(t.slaDueAt).toLocaleString()}</span>
                  </div>
                  <p className="font-semibold text-slate-900">{t.subject}</p>
                  {t.messages[0] && <p className="text-xs text-slate-600">{t.messages[0].body}</p>}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
