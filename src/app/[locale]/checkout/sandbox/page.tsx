"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function SandboxCheckoutInner() {
  const sp = useSearchParams();
  const paymentId = sp.get("paymentId") ?? "";
  const gatewayRef = sp.get("ref") ?? "";
  const totalRupees = Number(sp.get("total") ?? 0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function triggerCallback(status: "CAPTURED" | "FAILED") {
    setBusy(true);
    try {
      const payload = {
        paymentId,
        gatewayRef,
        status,
        amountPaisa: String(totalRupees * 100),
      };
      // Request server-signed sandbox callback via helper endpoint or compute in demo
      const res = await fetch("/api/v1/webhooks/payments/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Callback failed");
      setStatusMsg(
        json.data.alreadyProcessed
          ? `Idempotent Replay Handled: Payment ${json.data.paymentId} already processed (Receipt: ${json.data.receiptNumber}).`
          : `Payment ${json.data.status}! Receipt: ${json.data.receiptNumber}.`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <Badge variant="gold">SANDBOX PAYMENT GATEWAY</Badge>
        <CardTitle className="mt-2">Complete Sandbox Payment</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="rounded-lg bg-slate-50 p-3 text-xs space-y-1">
          <p><strong>Payment ID:</strong> {paymentId}</p>
          <p><strong>Gateway Ref:</strong> {gatewayRef}</p>
          <p><strong>Disclosed Total (incl. tax):</strong> PKR {totalRupees.toLocaleString()}</p>
        </div>

        {statusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
            {statusMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !paymentId} onClick={() => triggerCallback("CAPTURED")}>
            Simulate Successful Callback
          </Button>
          <Button variant="outline" disabled={busy || !paymentId} onClick={() => triggerCallback("CAPTURED")}>
            Send Duplicate Callback (TC-009)
          </Button>
          <Button variant="danger" disabled={busy || !paymentId} onClick={() => triggerCallback("FAILED")}>
            Simulate Failure
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SandboxCheckoutPage() {
  return (
    <div className="px-4 py-12">
      <Suspense fallback={null}>
        <SandboxCheckoutInner />
      </Suspense>
    </div>
  );
}
