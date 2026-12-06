"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Calendar, Flag, Handshake, Mail } from "lucide-react";

export function ListingDetailActions({
  listingId,
  listingCode,
  defaultOfferRupees,
}: {
  listingId: string;
  listingCode: string;
  defaultOfferRupees: number;
}) {
  const [tab, setTab] = useState<"ENQUIRY" | "VISIT" | "OFFER" | "REPORT">("ENQUIRY");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Enquiry fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState(`Hello, I am interested in ${listingCode}. Please share availability.`);

  // Visit fields
  const [visitDate, setVisitDate] = useState(
    new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 16),
  );
  const [visitMode, setVisitMode] = useState<"IN_PERSON" | "VIRTUAL">("IN_PERSON");

  // Offer fields
  const [offerAmount, setOfferAmount] = useState(String(Math.round(defaultOfferRupees * 0.95)));
  const [offerTerms, setOfferTerms] = useState("Subject to document verification & Fard inspection");

  // Report fields
  const [reportCat, setReportCat] = useState("FAKE_AD");
  const [reportDesc, setReportDesc] = useState("");

  async function submitEnquiry(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          senderName: name,
          senderEmail: email,
          senderPhone: phone || undefined,
          message,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Failed to send enquiry");
      setFeedback({ ok: true, text: "Enquiry sent & acknowledged! Check your Dashboard > Messages." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function submitVisit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          scheduledFor: new Date(visitDate).toISOString(),
          mode: visitMode,
          notes: `Visit request for ${listingCode}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Sign in required to schedule visits");
      setFeedback({ ok: true, text: "Visit requested! Track status in Dashboard > Visits." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function submitOffer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          amountRupees: Number(offerAmount),
          terms: offerTerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Sign in required to submit offers");
      setFeedback({ ok: true, text: "Non-binding offer submitted! Track negotiation in Dashboard > Offers." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  async function submitFraudReport(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/fraud-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, category: reportCat, description: reportDesc }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Could not submit report");
      setReportDesc("");
      setFeedback({ ok: true, text: "Confidential fraud report logged for review." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contact &amp; Actions</CardTitle>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(
            [
              { id: "ENQUIRY", label: "Enquire", icon: Mail },
              { id: "VISIT", label: "Visit", icon: Calendar },
              { id: "OFFER", label: "Offer", icon: Handshake },
              { id: "REPORT", label: "Report", icon: Flag },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setFeedback(null);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === t.id ? "bg-[#0B4F3E] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>
      </CardHeader>
      <CardContent>
        {feedback && (
          <div
            className={`mb-3 rounded-lg border px-3 py-2 text-xs ${
              feedback.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {tab === "ENQUIRY" && (
          <form onSubmit={submitEnquiry} className="space-y-3">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your Full Name" required />
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your Email" required />
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (+92...)" />
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} required />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Sending..." : "Send Enquiry"}
            </Button>
          </form>
        )}

        {tab === "VISIT" && (
          <form onSubmit={submitVisit} className="space-y-3">
            <Select value={visitMode} onChange={(e) => setVisitMode(e.target.value as "IN_PERSON" | "VIRTUAL")}>
              <option value="IN_PERSON">In-Person Site Visit</option>
              <option value="VIRTUAL">Virtual Video Viewing</option>
            </Select>
            <Input
              type="datetime-local"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              required
            />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Requesting..." : "Request Appointment"}
            </Button>
          </form>
        )}

        {tab === "OFFER" && (
          <form onSubmit={submitOffer} className="space-y-3">
            <p className="rounded bg-amber-50 p-2 text-[11px] text-amber-900">
              All offers are non-binding expressions of interest (FR-BUY-008) subject to legal due diligence.
            </p>
            <Input
              type="number"
              value={offerAmount}
              onChange={(e) => setOfferAmount(e.target.value)}
              placeholder="Offer Amount (PKR)"
              required
            />
            <Textarea value={offerTerms} onChange={(e) => setOfferTerms(e.target.value)} placeholder="Proposed terms" />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Submitting..." : "Submit Non-Binding Offer"}
            </Button>
          </form>
        )}

        {tab === "REPORT" && (
          <form onSubmit={submitFraudReport} className="space-y-3">
            <Select value={reportCat} onChange={(e) => setReportCat(e.target.value)}>
              <option value="FAKE_AD">Misleading / Fake Listing</option>
              <option value="DUPLICATE_CLAIM">Duplicate / Unauthorized Claim</option>
              <option value="SCAM_DEPOSIT">Advance Deposit Scam</option>
              <option value="OTHER">Other Issue</option>
            </Select>
            <Textarea
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Describe the concern (confidential)..."
              required
            />
            <Button type="submit" variant="danger" disabled={busy} className="w-full">
              {busy ? "Submitting..." : "Submit Fraud Report"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
