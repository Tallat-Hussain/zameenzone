"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

function SandboxCheckoutInner() {
  const sp = useSearchParams();
  const paymentId = sp.get("paymentId") ?? "";
  const gatewayRef = sp.get("ref") ?? "";
  const totalRupees = Number(sp.get("total") ?? 0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [bankRef, setBankRef] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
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

  async function submitManualBankTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentId || !bankRef.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      let receiptStorageKey = `private/manual-ref-${Date.now()}.txt`;
      if (receiptFile) {
        const fd = new FormData();
        fd.append("file", receiptFile);
        fd.append("folder", "private");
        const upRes = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upRes.ok) throw new Error(upJson.error?.message || "Receipt upload failed");
        receiptStorageKey = upJson.data.storageKey;
      }

      const res = await fetch("/api/v1/payments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId,
          bankReference: bankRef.trim(),
          receiptStorageKey,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Manual submission failed");
      setStatusMsg(json.data.message);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader>
        <Badge variant="gold">CHECKOUT &amp; MANUAL BANK VERIFICATION</Badge>
        <CardTitle className="mt-2">Complete Order Payment</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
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

        <form onSubmit={submitManualBankTransfer} className="space-y-3 rounded-lg border border-slate-200 p-4 text-xs">
          <p className="font-semibold text-slate-900">Option 1: Manual Bank Transfer / IBFT Receipt</p>
          <p className="text-slate-600">
            Transfer PKR {totalRupees.toLocaleString()} and upload your bank receipt for Finance team verification.
          </p>
          <Input
            value={bankRef}
            onChange={(e) => setBankRef(e.target.value)}
            placeholder="Bank / IBFT / Raast Transaction Reference"
            required
          />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
            className="text-xs text-slate-600"
          />
          <Button type="submit" disabled={busy || !paymentId} className="w-full">
            Submit Bank Transfer Receipt
          </Button>
        </form>

        <div className="space-y-2 border-t border-slate-200 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Option 2: Sandbox Test Mode (Disabled in Production)
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy || !paymentId} onClick={() => triggerCallback("CAPTURED")}>
              Simulate Success
            </Button>
            <Button size="sm" variant="outline" disabled={busy || !paymentId} onClick={() => triggerCallback("CAPTURED")}>
              Duplicate Callback (TC-009)
            </Button>
            <Button size="sm" variant="danger" disabled={busy || !paymentId} onClick={() => triggerCallback("FAILED")}>
              Simulate Failure
            </Button>
          </div>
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
