"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";

export default function VerifierPortalPage() {
  const [modQueue, setModQueue] = useState<Array<{ id: string; listingId: string; title: string; status: string; authorId: string }>>([]);
  const [verCases, setVerCases] = useState<
    Array<{
      id: string;
      targetLevel: string;
      status: string;
      notes: string | null;
      requester: { fullName: string; cnicMasked: string | null };
      listing: { listingCode: string; title: string } | null;
    }>
  >([]);
  const [targetLevel, setTargetLevel] = useState("DOCUMENT_REVIEWED");
  const [docType, setDocType] = useState("FARD");
  const [idNumber, setIdNumber] = useState("3650212345671");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [mRes, vRes] = await Promise.all([
      fetch("/api/v1/listings?scope=moderation"),
      fetch("/api/v1/verification"),
    ]);
    if (mRes.ok) setModQueue((await mRes.json()).data.items ?? []);
    if (vRes.ok) setVerCases((await vRes.json()).data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function moderate(listingId: string, decision: "APPROVE" | "REJECT") {
    setMsg(null);
    const res = await fetch(`/api/v1/listings/${listingId}/moderate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        reason: decision === "APPROVE" ? "Verified by independent moderator" : "Incomplete details",
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Listing moderated -> ${json.data.status}` : json.error?.message);
    load();
  }

  async function decideCase(caseId: string, decision: "APPROVE_BADGE" | "REJECT" | "REVOKE") {
    setMsg(null);
    const res = await fetch(`/api/v1/verification/${caseId}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        notes: `Officer decision: ${decision}`,
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Case updated -> ${json.data.status}` : json.error?.message);
    load();
  }

  async function submitNewVerification(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetLevel,
        docType,
        idNumber,
        notes: "Submitted via Verification Portal",
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? "Verification request queued for officer review!" : json.error?.message);
    load();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Verification &amp; Moderation Portal</h1>
        <p className="text-sm text-slate-600">
          Listing moderation enforces different-user approval (BR-011). Verification issues scoped badges across 7 levels (never auto-certified on integration failure, BR-023).
        </p>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">{msg}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader><CardTitle>Request Verification (Any User)</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submitNewVerification} className="space-y-3">
              <Select value={targetLevel} onChange={(e) => setTargetLevel(e.target.value)}>
                <option value="IDENTITY_VERIFIED">Identity Verified</option>
                <option value="BUSINESS_VERIFIED">Business Verified</option>
                <option value="DOCUMENT_REVIEWED">Document Reviewed</option>
                <option value="LOCATION_VERIFIED">Location Verified</option>
                <option value="PHYSICALLY_INSPECTED">Physically Inspected</option>
                <option value="AUTHORITY_CONFIRMED">Authority Confirmed</option>
              </Select>
              <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="CNIC">CNIC (Encrypted &amp; Masked)</option>
                <option value="FARD">Fard / Land Record</option>
                <option value="REGISTRY">Registry</option>
                <option value="ALLOTMENT">Allotment Letter</option>
                <option value="NOC">NOC</option>
              </Select>
              <Input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} placeholder="CNIC / Doc Ref" />
              <Button type="submit" className="w-full">Submit Verification Case</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Moderation Queue ({modQueue.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {modQueue.length === 0 ? (
              <p className="text-slate-500">No submitted listings in the moderation queue. Verifier or Compliance access (with MFA) is required.</p>
            ) : (
              modQueue.map((l) => (
                <div key={l.id} className="rounded border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{l.listingId}</span>
                    <Badge variant="gold">{l.status}</Badge>
                  </div>
                  <p className="font-medium text-slate-900">{l.title}</p>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => moderate(l.id, "APPROVE")}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => moderate(l.id, "REJECT")}>Reject</Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Verification Cases ({verCases.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {verCases.map((c) => (
              <div key={c.id} className="rounded border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="blue">{c.targetLevel}</Badge>
                  <Badge variant="emerald">{c.status}</Badge>
                </div>
                <p className="font-semibold text-slate-900">
                  {c.requester.fullName} {c.requester.cnicMasked ? `(${c.requester.cnicMasked})` : ""}
                </p>
                {c.listing && <p className="text-slate-600">Listing: {c.listing.listingCode}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {(c.status === "OFFICER_REVIEW" || c.status === "APPEALED") && (
                    <>
                      <Button size="sm" onClick={() => decideCase(c.id, "APPROVE_BADGE")}>Grant Badge</Button>
                      <Button size="sm" variant="danger" onClick={() => decideCase(c.id, "REJECT")}>Reject</Button>
                    </>
                  )}
                  {c.status === "APPROVED_BADGE" && (
                    <Button size="sm" variant="danger" onClick={() => decideCase(c.id, "REVOKE")}>Request Revoke</Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
