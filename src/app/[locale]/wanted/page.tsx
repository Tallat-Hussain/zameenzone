"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface WantedItem {
  id: string;
  purpose: string;
  category: string;
  subType: string;
  city: string;
  locality: string | null;
  maxPriceRupees: number;
  notes: string;
  user: { fullName: string };
}

export default function WantedPage() {
  const [ads, setAds] = useState<WantedItem[]>([]);
  const [purpose, setPurpose] = useState("BUY");
  const [city, setCity] = useState("Sahiwal");
  const [subType, setSubType] = useState("HOUSE");
  const [maxPrice, setMaxPrice] = useState("20000000");
  const [notes, setNotes] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/v1/wanted");
    const json = await res.json();
    if (json.success) setAds(json.data);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch("/api/v1/wanted", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose,
        category: "RESIDENTIAL",
        subType,
        city,
        maxPriceRupees: Number(maxPrice),
        notes,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusMsg(json.error?.message || "Please sign in to post a wanted ad.");
      return;
    }
    setNotes("");
    setStatusMsg("Wanted ad published.");
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">Wanted Property Requests</h1>
      <p className="mt-1 text-sm text-slate-600">Buyers and tenants can post specific requirements for agents and owners.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader><CardTitle>Post a Wanted Ad</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                <option value="BUY">Want to Buy</option>
                <option value="RENT">Want to Rent</option>
              </Select>
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City (e.g. Sahiwal)" required />
              <Select value={subType} onChange={(e) => setSubType(e.target.value)}>
                <option value="HOUSE">House</option>
                <option value="RESIDENTIAL_PLOT">Residential Plot</option>
                <option value="FLAT">Flat / Apartment</option>
                <option value="SHOP">Commercial Shop</option>
              </Select>
              <Input type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max Budget (PKR)" required />
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preferred locality, size, possession..." required />
              {statusMsg && <p className="text-xs text-[#0B4F3E]">{statusMsg}</p>}
              <Button type="submit" className="w-full">Post Request</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3 lg:col-span-2">
          {ads.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-sm text-slate-500">No wanted ads posted yet.</CardContent></Card>
          ) : (
            ads.map((ad) => (
              <Card key={ad.id}>
                <CardContent className="py-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="emerald">{ad.purpose}</Badge>
                      <span className="font-semibold text-slate-900">{ad.subType} in {ad.city}</span>
                    </div>
                    <span className="font-semibold text-[#0B4F3E]">Max PKR {ad.maxPriceRupees.toLocaleString()}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{ad.notes}</p>
                  <p className="mt-1 text-xs text-slate-500">Posted by {ad.user.fullName}</p>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
