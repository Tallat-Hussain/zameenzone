"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface TenancyRow {
  id: string;
  tenantName: string;
  tenantPhone: string;
  monthlyRentRupees: number;
  depositRupees: number;
  status: string;
  property: { subType: string; city: string; locality: string };
  rentSchedules: Array<{ id: string; dueDate: string; amountRupees: number; status: string }>;
  maintenance: Array<{ id: string; title: string; costRupees: number; status: string }>;
}

export default function TenancyPortalPage() {
  const [occupancyPct, setOccupancyPct] = useState(0);
  const [tenancies, setTenancies] = useState<TenancyRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  async function load() {
    const res = await fetch("/api/v1/tenancy");
    if (res.ok) {
      const json = await res.json();
      setOccupancyPct(json.data.occupancyPct);
      setTenancies(json.data.tenancies);
    }
    setLoaded(true);
  }

  useEffect(() => {
    load();
  }, []);

  async function markRentPaid(scheduleId: string) {
    await fetch("/api/v1/tenancy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "PAY_RENT", scheduleId }),
    });
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Property &amp; Tenancy Management</h1>
          <p className="text-sm text-slate-600">Track portfolio occupancy, rent schedules, maintenance requests, and security deposits.</p>
        </div>
        <Badge variant="emerald">Portfolio Occupancy: {occupancyPct}%</Badge>
      </div>

      {loaded && tenancies.length === 0 ? (
        <Card><CardContent className="py-10 text-sm text-slate-500">No tenancies found for your account yet. Sign in as a property owner, agent, or tenant to manage tenancies.</CardContent></Card>
      ) : (
        <div className="space-y-4">
          {tenancies.map((t) => (
            <Card key={t.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>{t.property.subType} — {t.property.locality}, {t.property.city}</CardTitle>
                  <p className="text-xs text-slate-600">
                    Tenant: {t.tenantName} ({t.tenantPhone}) &bull; Rent: PKR {t.monthlyRentRupees.toLocaleString()}/mo &bull; Deposit Held: PKR {t.depositRupees.toLocaleString()}
                  </p>
                </div>
                <Badge variant="blue">{t.status}</Badge>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="font-semibold text-slate-700">Rent Schedule</p>
                {t.rentSchedules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                    <span>Due {new Date(r.dueDate).toDateString()} — PKR {r.amountRupees.toLocaleString()}</span>
                    {r.status === "PAID" ? (
                      <Badge variant="emerald">PAID</Badge>
                    ) : (
                      <Button size="sm" onClick={() => markRentPaid(r.id)}>Mark Paid</Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
