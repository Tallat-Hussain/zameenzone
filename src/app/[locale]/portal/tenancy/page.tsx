"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface TenancyRow {
  id: string;
  tenantName: string;
  tenantPhone: string;
  monthlyRentRupees: number;
  depositRupees: number;
  status: string;
  property: { id: string; subType: string; city: string; locality: string };
  rentSchedules: Array<{ id: string; dueDate: string; amountRupees: number; status: string }>;
  maintenance: Array<{ id: string; title: string; costRupees: number; status: string }>;
  deposits: Array<{ id: string; amountRupees: number; deductionRupees: number; status: string }>;
}

interface PropertyOption {
  id: string;
  subType: string;
  city: string;
  locality: string;
}

export default function TenancyPortalPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [occupancyPct, setOccupancyPct] = useState(0);
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [tenancies, setTenancies] = useState<TenancyRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [propertyId, setPropertyId] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [tenantPhone, setTenantPhone] = useState("");
  const [monthlyRentRupees, setMonthlyRentRupees] = useState("65000");
  const [depositRupees, setDepositRupees] = useState("130000");
  const [maintTitle, setMaintTitle] = useState("");
  const [maintCost, setMaintCost] = useState("2500");
  const [maintTenancyId, setMaintTenancyId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const sessRes = await fetch("/api/v1/auth/session");
    const sess = sessRes.ok ? await sessRes.json() : null;
    if (!sess?.data?.authenticated) {
      setAuthenticated(false);
      setLoaded(true);
      return;
    }
    setAuthenticated(true);
    const res = await fetch("/api/v1/tenancy");
    if (res.ok) {
      const json = await res.json();
      setOccupancyPct(json.data.occupancyPct ?? 0);
      setProperties(json.data.properties ?? []);
      setTenancies(json.data.tenancies ?? []);
      if (json.data.properties?.[0] && !propertyId) setPropertyId(json.data.properties[0].id);
      if (json.data.tenancies?.[0] && !maintTenancyId) setMaintTenancyId(json.data.tenancies[0].id);
    }
    setLoaded(true);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createNewTenancy(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const start = new Date();
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    const res = await fetch("/api/v1/tenancy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId,
        tenantName,
        tenantPhone,
        monthlyRentRupees: Number(monthlyRentRupees),
        depositRupees: Number(depositRupees),
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Failed to create tenancy");
      return;
    }
    setTenantName("");
    setTenantPhone("");
    setMsg("Tenancy created with 3 monthly rent schedules & deposit record.");
    load();
  }

  async function createMaintenance(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/tenancy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "MAINTENANCE",
        tenancyId: maintTenancyId,
        title: maintTitle,
        costRupees: Number(maintCost),
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? "Maintenance request logged." : json.error?.message || "Failed");
    if (res.ok) {
      setMaintTitle("");
      load();
    }
  }

  async function markRentPaid(scheduleId: string) {
    await fetch("/api/v1/tenancy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "PAY_RENT", scheduleId }),
    });
    load();
  }

  async function releaseDeposit(depositId: string) {
    await fetch("/api/v1/tenancy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "RELEASE_DEPOSIT", depositId, deductionRupees: 0 }),
    });
    load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Property &amp; Tenancy Management</h1>
          <p className="text-sm text-slate-600">
            Track portfolio occupancy, rent schedules, maintenance requests, and security deposits.
          </p>
        </div>
        <Badge variant="emerald">Portfolio Occupancy: {occupancyPct}%</Badge>
      </div>

      {msg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
          {msg}
        </div>
      )}

      {!loaded ? (
        <div className="py-10 text-sm text-slate-500">Loading tenancy workspace...</div>
      ) : !authenticated ? (
        <Card>
          <CardContent className="py-10 text-sm text-slate-500">
            Sign in as a property owner, landlord, agent, or tenant to view and manage tenancies.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>New Tenancy Lease</CardTitle></CardHeader>
              <CardContent>
                {properties.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Create a property listing first before adding a tenancy lease.
                  </p>
                ) : (
                  <form onSubmit={createNewTenancy} className="space-y-3 text-xs">
                    <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                      {properties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.subType} — {p.locality}, {p.city}
                        </option>
                      ))}
                    </Select>
                    <Input value={tenantName} onChange={(e) => setTenantName(e.target.value)} placeholder="Tenant Full Name" required />
                    <Input value={tenantPhone} onChange={(e) => setTenantPhone(e.target.value)} placeholder="Tenant Phone" required />
                    <div className="grid grid-cols-2 gap-2">
                      <Input type="number" value={monthlyRentRupees} onChange={(e) => setMonthlyRentRupees(e.target.value)} placeholder="Rent PKR" required />
                      <Input type="number" value={depositRupees} onChange={(e) => setDepositRupees(e.target.value)} placeholder="Deposit PKR" required />
                    </div>
                    <Button type="submit" className="w-full">Create Lease</Button>
                  </form>
                )}
              </CardContent>
            </Card>

            {tenancies.length > 0 && (
              <Card>
                <CardHeader><CardTitle>Log Maintenance</CardTitle></CardHeader>
                <CardContent>
                  <form onSubmit={createMaintenance} className="space-y-3 text-xs">
                    <Select value={maintTenancyId} onChange={(e) => setMaintTenancyId(e.target.value)}>
                      {tenancies.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.tenantName} — {t.property.locality}
                        </option>
                      ))}
                    </Select>
                    <Input value={maintTitle} onChange={(e) => setMaintTitle(e.target.value)} placeholder="Issue title" required />
                    <Input type="number" value={maintCost} onChange={(e) => setMaintCost(e.target.value)} placeholder="Estimated PKR" />
                    <Button type="submit" variant="outline" className="w-full">Log Maintenance</Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>

          <div className="space-y-4 lg:col-span-2">
            {tenancies.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-sm text-slate-500">
                  No tenancies recorded yet. Add your first lease from the form on the left.
                </CardContent>
              </Card>
            ) : (
              tenancies.map((t) => (
                <Card key={t.id}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>{t.property.subType} — {t.property.locality}, {t.property.city}</CardTitle>
                      <p className="text-xs text-slate-600">
                        Tenant: {t.tenantName} ({t.tenantPhone}) &bull; Rent: PKR {t.monthlyRentRupees.toLocaleString()}/mo &bull; Deposit: PKR {t.depositRupees.toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="blue">{t.status}</Badge>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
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
                    {t.deposits.length > 0 && (
                      <div className="space-y-1 pt-2">
                        <p className="font-semibold text-slate-700">Security Deposits</p>
                        {t.deposits.map((d) => (
                          <div key={d.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                            <span>PKR {d.amountRupees.toLocaleString()} ({d.status})</span>
                            {d.status === "HELD" && (
                              <Button size="sm" variant="outline" onClick={() => releaseDeposit(d.id)}>Refund Deposit</Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {t.maintenance.length > 0 && (
                      <div className="space-y-1 pt-2">
                        <p className="font-semibold text-slate-700">Maintenance Requests</p>
                        {t.maintenance.map((m) => (
                          <div key={m.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                            <span>{m.title} — PKR {m.costRupees.toLocaleString()}</span>
                            <Badge variant="slate">{m.status}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
