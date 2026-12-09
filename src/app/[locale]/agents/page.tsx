"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ShieldCheck, Star, MapPin } from "lucide-react";

interface Agency {
  id: string;
  name: string;
  city: string | null;
  tagline: string | null;
  verificationStatus: string;
  ratingAvg: number;
  reviewCount: number;
  fbrNtn: string | null;
  _count: { listings: number; members: number };
}

export default function AgentsPage() {
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [cityFilter, setCityFilter] = useState("");
  const [selectedAgencyId, setSelectedAgencyId] = useState("");
  const [rating, setRating] = useState("5");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function load(city?: string) {
    const qs = city ? `?city=${encodeURIComponent(city)}` : "";
    const res = await fetch(`/api/v1/agents${qs}`);
    const json = await res.json();
    if (json.success) {
      setAgencies(json.data);
      if (json.data[0] && !selectedAgencyId) setSelectedAgencyId(json.data[0].id);
    }
  }

  useEffect(() => {
    load(cityFilter);
  }, [cityFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "AGENCY",
        targetId: selectedAgencyId,
        rating: Number(rating),
        title,
        body,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Sign in required to submit reviews");
      return;
    }
    setTitle("");
    setBody("");
    setMsg("Review published!");
    load(cityFilter);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Real Estate Agencies &amp; Brokers</h1>
          <p className="text-sm text-slate-600">Directory of registered Pakistani real estate agencies with verification credentials and client reviews.</p>
        </div>
        <Select className="w-48" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
          <option value="">All Cities</option>
          <option value="Sahiwal">Sahiwal</option>
          <option value="Lahore">Lahore</option>
          <option value="Islamabad">Islamabad</option>
          <option value="Karachi">Karachi</option>
          <option value="Multan">Multan</option>
          <option value="Faisalabad">Faisalabad</option>
        </Select>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {agencies.length === 0 ? (
            <Card className="sm:col-span-2">
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No agencies registered yet. Register an agency owner account to appear in the directory.
              </CardContent>
            </Card>
          ) : (
            agencies.map((a) => (
            <Card key={a.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant={a.verificationStatus === "VERIFIED" ? "blue" : "slate"}>
                    {a.verificationStatus === "VERIFIED" && <ShieldCheck className="h-3 w-3" aria-hidden="true" />}
                    {a.verificationStatus}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    {a.ratingAvg.toFixed(1)} ({a.reviewCount})
                  </span>
                </div>
                <CardTitle className="mt-2">{a.name}</CardTitle>
                <p className="flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {a.city ?? "Pakistan"} &bull; {a._count.listings} active listings
                </p>
              </CardHeader>
              <CardContent className="text-xs text-slate-600 space-y-1">
                <p>{a.tagline}</p>
                {a.fbrNtn && <p className="font-mono text-[11px]">FBR Ref: {a.fbrNtn}</p>}
              </CardContent>
            </Card>
            ))
          )}
        </div>

        <Card className="h-fit">
          <CardHeader><CardTitle>Review an Agency</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submitReview} className="space-y-3">
              <Select value={selectedAgencyId} onChange={(e) => setSelectedAgencyId(e.target.value)}>
                {agencies.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
              <Select value={rating} onChange={(e) => setRating(e.target.value)}>
                <option value="5">5 Stars — Excellent</option>
                <option value="4">4 Stars — Good</option>
                <option value="3">3 Stars — Average</option>
                <option value="2">2 Stars — Poor</option>
                <option value="1">1 Star — Unsatisfactory</option>
              </Select>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Review title" required />
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share your experience..." required />
              {msg && <p className="text-xs text-[#0B4F3E]">{msg}</p>}
              <Button type="submit" className="w-full">Submit Review</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
