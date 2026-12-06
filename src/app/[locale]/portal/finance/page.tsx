"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  purpose: string;
  totalRupees: number;
  status: string;
  payments: Array<{
    id: string;
    gateway: string;
    status: string;
    capturedRupees: number;
    refundedRupees: number;
    receiptNumber: string | null;
  }>;
}

export default function FinancePortalPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [refundAmount, setRefundAmount] = useState("1000");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/v1/payments");
    if (res.ok) setInvoices((await res.json()).data ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function requestRefund(paymentId: string) {
    setMsg(null);
    const res = await fetch("/api/v1/refunds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentId,
        amountRupees: Number(refundAmount),
        reason: "Customer service refund request",
      }),
    });
    const json = await res.json();
    setMsg(
      res.ok
        ? `Refund status: ${json.data.status} (Approval ID: ${json.data.approvalRequestId ?? json.data.refundId})`
        : json.error?.message,
    );
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Finance &amp; Settlement Portal</h1>
      <p className="mt-1 text-sm text-slate-600">
        Refunds require FINANCE role + dual approval and are strictly capped at remaining captured amount (TC-017).
      </p>

      {msg && <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">{msg}</div>}

      <div className="mt-4 flex items-center gap-2">
        <label className="text-xs font-medium text-slate-600">Refund Amount (PKR):</label>
        <Input className="w-36" type="number" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
      </div>

      <div className="mt-6 space-y-3">
        {invoices.length === 0 ? (
          <Card><CardContent className="py-8 text-sm text-slate-500">Sign in with a Finance Officer account (MFA required) to inspect invoices and process refunds.</CardContent></Card>
        ) : (
          invoices.map((inv) => (
            <Card key={inv.id}>
              <CardHeader className="flex flex-row items-center justify-between py-3">
                <CardTitle className="text-sm">{inv.invoiceNumber} — {inv.purpose}</CardTitle>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#0B4F3E]">PKR {inv.totalRupees.toLocaleString()}</span>
                  <Badge variant={inv.status === "PAID" ? "emerald" : "gold"}>{inv.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 py-3 text-xs">
                {inv.payments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2.5">
                    <span>
                      {p.gateway} &bull; {p.status} &bull; Captured: PKR {p.capturedRupees.toLocaleString()} &bull; Refunded: PKR {p.refundedRupees.toLocaleString()}
                      {p.receiptNumber ? ` (${p.receiptNumber})` : ""}
                    </span>
                    {p.status === "CAPTURED" && (
                      <Button size="sm" variant="outline" onClick={() => requestRefund(p.id)}>
                        Request Dual-Approval Refund
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
