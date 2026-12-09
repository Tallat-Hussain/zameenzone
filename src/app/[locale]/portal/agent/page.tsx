"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LEAD_STAGES } from "@/lib/constants";

interface LeadItem {
  id: string;
  title: string;
  stage: string;
  score: number;
  budgetRupees: number | null;
  customer: { fullName: string; phone: string | null } | null;
}

interface PlanItem {
  id: string;
  code: string;
  name: string;
  monthlyRupees: number;
  listingQuota: number;
  promoCredits: number;
}

interface OrgDetails {
  id: string;
  name: string;
  city: string;
  branches: Array<{ id: string; name: string; city: string; address: string; isHeadOffice: boolean }>;
  members: Array<{
    id: string;
    roleInOrg: string;
    title: string | null;
    user: { id: string; fullName: string; email: string };
    branch: { id: string; name: string } | null;
  }>;
}

export default function AgentPortalPage() {
  const locale = useLocale();
  const router = useRouter();
  const [tab, setTab] = useState<"LISTINGS" | "CRM" | "TEAM" | "BILLING">("LISTINGS");
  const [myListings, setMyListings] = useState<Array<{ id: string; listingId: string; title: string; status: string; priceFormatted: string }>>([]);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [pipeline, setPipeline] = useState<Record<string, number>>({});
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [orgs, setOrgs] = useState<OrgDetails[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);

  const [newLeadTitle, setNewLeadTitle] = useState("");
  const [newLeadName, setNewLeadName] = useState("");
  const [newLeadBudget, setNewLeadBudget] = useState("15000000");

  // Agency branch & employee state
  const [branchName, setBranchName] = useState("");
  const [branchCity, setBranchCity] = useState("Sahiwal");
  const [branchAddress, setBranchAddress] = useState("");
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPass, setEmpPass] = useState("");
  const [empBranchId, setEmpBranchId] = useState("");
  const [empRole, setEmpRole] = useState<"MANAGER" | "AGENT" | "STAFF">("AGENT");

  const [coupon, setCoupon] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sessRes = await fetch("/api/v1/auth/session");
    const sess = sessRes.ok ? await sessRes.json() : null;
    const subRes = await fetch("/api/v1/subscriptions");
    if (subRes.ok) setPlans((await subRes.json()).data.plans ?? []);

    if (!sess?.data?.authenticated) return;

    const meRes = await fetch("/api/v1/users/me");
    if (!meRes.ok) return;
    const meJson = await meRes.json();
    const firstOrgId = meJson.data.roles.find((r: { organizationId: string | null }) => r.organizationId)?.organizationId ?? null;
    setOrgId(firstOrgId);

    const [lstRes, orgRes] = await Promise.all([
      fetch("/api/v1/listings?scope=mine"),
      fetch("/api/v1/organizations?mine=1"),
    ]);
    if (lstRes.ok) setMyListings((await lstRes.json()).data.items ?? []);
    if (orgRes.ok) setOrgs((await orgRes.json()).data ?? []);

    if (firstOrgId) {
      const crmRes = await fetch(`/api/v1/crm?organizationId=${encodeURIComponent(firstOrgId)}`);
      if (crmRes.ok) {
        const crmJson = await crmRes.json();
        setLeads(crmJson.data.leads ?? []);
        setPipeline(crmJson.data.pipelineSummary ?? {});
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submitDraft(listingId: string) {
    const res = await fetch(`/api/v1/listings/${listingId}/submit`, { method: "POST" });
    const json = await res.json();
    setMsg(res.ok ? `Listing ${json.data.listingId} submitted for moderation.` : json.error?.message);
    load();
  }

  async function lifecycleAction(listingId: string, action: "SOLD_RENTED" | "ARCHIVED") {
    const res = await fetch(`/api/v1/listings/${listingId}/archive`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) load();
  }

  async function createLead(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) return;
    const res = await fetch("/api/v1/crm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationId: orgId,
        customerName: newLeadName,
        title: newLeadTitle,
        budgetRupees: Number(newLeadBudget),
      }),
    });
    if (res.ok) {
      setNewLeadTitle("");
      setNewLeadName("");
      load();
    }
  }

  async function advanceLead(leadId: string, stage: string) {
    const res = await fetch("/api/v1/crm", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId,
        stage,
        ...(stage === "LOST" ? { lostReason: "Client paused search" } : {}),
      }),
    });
    const json = await res.json();
    if (!res.ok) setMsg(json.error?.message || "Invalid transition");
    else load();
  }

  async function addBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) return;
    const res = await fetch("/api/v1/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "BRANCH",
        organizationId: orgId,
        name: branchName,
        city: branchCity,
        address: branchAddress,
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Branch "${json.data.name}" added.` : json.error?.message || "Failed to add branch");
    if (res.ok) {
      setBranchName("");
      setBranchAddress("");
      load();
    }
  }

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) return;
    const res = await fetch("/api/v1/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationId: orgId,
        fullName: empName,
        email: empEmail,
        password: empPass,
        branchId: empBranchId || undefined,
        roleInOrg: empRole,
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Employee added: ${json.data.user?.fullName ?? empName}` : json.error?.message || "Failed");
    if (res.ok) {
      setEmpName("");
      setEmpEmail("");
      setEmpPass("");
      load();
    }
  }

  async function startCheckout(purpose: "SUBSCRIPTION" | "PROMOTION", referenceId: string) {
    const res = await fetch("/api/v1/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose, referenceId, couponCode: coupon || undefined, organizationId: orgId ?? undefined }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Checkout failed");
      return;
    }
    router.push(
      `/${locale}/checkout/sandbox?invoiceId=${json.data.invoiceId}&paymentId=${json.data.paymentId}&ref=${encodeURIComponent(json.data.gatewayRef)}&total=${json.data.feeBreakdown.totalRupees}`,
    );
  }

  const activeOrg = orgs.find((o) => o.id === orgId) ?? orgs[0];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Agent &amp; Agency Portal</h1>
          <p className="text-sm text-slate-600">
            Manage property inventory, organization-isolated CRM pipeline, agency branches/team, and subscriptions.
          </p>
        </div>
        <Link href={`/${locale}/listings/new`} className="rounded-lg bg-[#0B4F3E] px-4 py-2 text-xs font-semibold text-white">
          + New Listing
        </Link>
      </div>

      {msg && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">{msg}</div>}

      <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(["LISTINGS", "CRM", "TEAM", "BILLING"] as const).map((t) => (
          <Button key={t} size="sm" variant={tab === t ? "primary" : "ghost"} onClick={() => setTab(t)}>
            {t === "CRM"
              ? "CRM Pipeline"
              : t === "TEAM"
                ? "Branches & Team"
                : t === "BILLING"
                  ? "Packages & Billing"
                  : "My Listings"}
          </Button>
        ))}
      </div>

      {tab === "LISTINGS" && (
        <Card>
          <CardHeader><CardTitle>My Inventory ({myListings.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myListings.length === 0 ? (
              <p className="text-slate-500">No listings yet. Sign in as an Agent, Agency Owner, or Seller and click + New Listing.</p>
            ) : (
              myListings.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                  <div>
                    <Link href={`/${locale}/listings/${l.id}`} className="font-semibold text-slate-900 hover:text-[#0B4F3E]">
                      {l.listingId} — {l.title}
                    </Link>
                    <p className="text-slate-600">{l.priceFormatted}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="emerald">{l.status}</Badge>
                    <Link
                      href={`/${locale}/listings/new?editId=${l.id}`}
                      className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Edit
                    </Link>
                    {l.status === "DRAFT" && <Button size="sm" onClick={() => submitDraft(l.id)}>Submit</Button>}
                    {l.status === "PUBLISHED" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => lifecycleAction(l.id, "SOLD_RENTED")}>Mark Sold</Button>
                        <Button size="sm" variant="secondary" onClick={() => startCheckout("PROMOTION", l.id)}>Promote</Button>
                      </>
                    )}
                    {(l.status === "EXPIRED" || l.status === "SOLD" || l.status === "RENTED") && (
                      <Button size="sm" variant="outline" onClick={() => lifecycleAction(l.id, "ARCHIVED")}>Archive</Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "CRM" && (
        <div className="space-y-6">
          {!orgId ? (
            <Card><CardContent className="py-8 text-sm text-slate-500">Sign in as an Agent or Agency Owner to access organization-isolated CRM.</CardContent></Card>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {LEAD_STAGES.map((st) => (
                  <div key={st} className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                    <p className="text-[10px] font-semibold text-slate-500">{st}</p>
                    <p className="font-display text-lg font-bold text-[#0B4F3E]">{pipeline[st] ?? 0}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="h-fit">
                  <CardHeader><CardTitle>Capture New Lead</CardTitle></CardHeader>
                  <CardContent>
                    <form onSubmit={createLead} className="space-y-3">
                      <Input value={newLeadName} onChange={(e) => setNewLeadName(e.target.value)} placeholder="Prospect Name" required />
                      <Input value={newLeadTitle} onChange={(e) => setNewLeadTitle(e.target.value)} placeholder="Requirement (e.g. 10 Marla Plot)" required />
                      <Input type="number" value={newLeadBudget} onChange={(e) => setNewLeadBudget(e.target.value)} placeholder="Budget PKR" />
                      <Button type="submit" className="w-full">Add Lead</Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                  <CardHeader><CardTitle>Organization Leads ({leads.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {leads.map((lead) => (
                      <div key={lead.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                        <div>
                          <p className="font-semibold text-slate-900">{lead.title}</p>
                          <p className="text-slate-600">
                            {lead.customer?.fullName ?? "Prospect"} &bull; Score: {lead.score}/100
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="blue">{lead.stage}</Badge>
                          <Select
                            className="h-8 w-36 text-xs"
                            value=""
                            onChange={(e) => e.target.value && advanceLead(lead.id, e.target.value)}
                          >
                            <option value="">Move stage...</option>
                            {LEAD_STAGES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </Select>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "TEAM" && (
        <div className="space-y-6">
          {!activeOrg ? (
            <Card>
              <CardContent className="py-8 text-sm text-slate-500">
                Sign in with an Agency Owner or Organization account to manage branches and employees.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Branches — {activeOrg.name}</CardTitle></CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <form onSubmit={addBranch} className="space-y-2 rounded border border-slate-200 p-3">
                    <Input value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="Branch Name (e.g. Farid Town Branch)" required />
                    <Input value={branchCity} onChange={(e) => setBranchCity(e.target.value)} placeholder="City" required />
                    <Input value={branchAddress} onChange={(e) => setBranchAddress(e.target.value)} placeholder="Street Address" required />
                    <Button type="submit" size="sm" className="w-full">Add Branch</Button>
                  </form>
                  {activeOrg.branches.map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                      <div>
                        <p className="font-semibold text-slate-900">{b.name}</p>
                        <p className="text-slate-600">{b.address}, {b.city}</p>
                      </div>
                      {b.isHeadOffice && <Badge variant="emerald">Head Office</Badge>}
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Team Members ({activeOrg.members.length})</CardTitle></CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <form onSubmit={addEmployee} className="space-y-2 rounded border border-slate-200 p-3">
                    <Input value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="Employee Full Name" required />
                    <Input type="email" value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} placeholder="Employee Email" required />
                    <Input type="password" value={empPass} onChange={(e) => setEmpPass(e.target.value)} placeholder="Temporary Password (min 8 chars)" required />
                    <div className="grid grid-cols-2 gap-2">
                      <Select value={empRole} onChange={(e) => setEmpRole(e.target.value as "MANAGER" | "AGENT" | "STAFF")}>
                        <option value="AGENT">Agent</option>
                        <option value="MANAGER">Manager</option>
                        <option value="STAFF">Staff</option>
                      </Select>
                      <Select value={empBranchId} onChange={(e) => setEmpBranchId(e.target.value)}>
                        <option value="">All Branches</option>
                        {activeOrg.branches.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </Select>
                    </div>
                    <Button type="submit" size="sm" className="w-full">Add Team Employee</Button>
                  </form>
                  {activeOrg.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                      <div>
                        <p className="font-semibold text-slate-900">{m.user.fullName}</p>
                        <p className="text-slate-600">{m.user.email} {m.branch ? `• ${m.branch.name}` : ""}</p>
                      </div>
                      <Badge variant="blue">{m.roleInOrg}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === "BILLING" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-700">Coupon Code:</label>
            <Input className="w-44" value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Optional promo code" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => (
              <Card key={p.id}>
                <CardHeader>
                  <Badge variant="emerald">{p.code}</Badge>
                  <CardTitle className="mt-2">{p.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <p className="font-display text-2xl font-bold text-[#0B4F3E]">
                    PKR {p.monthlyRupees.toLocaleString()}/mo
                  </p>
                  <p>{p.listingQuota} listings &bull; {p.promoCredits} promo credits</p>
                  {p.monthlyRupees > 0 && (
                    <Button size="sm" className="w-full" onClick={() => startCheckout("SUBSCRIPTION", p.id)}>
                      Subscribe (Checkout)
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
