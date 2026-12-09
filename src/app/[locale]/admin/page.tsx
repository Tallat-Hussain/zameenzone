"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ShieldCheck, Play, LogOut, Lock } from "lucide-react";
import { formatKarachiDateTime } from "@/lib/time";

type AdminTab =
  | "OVERVIEW"
  | "USERS"
  | "MODERATION"
  | "VERIFICATION"
  | "FINANCE"
  | "SUPPORT"
  | "CMS"
  | "CONFIG"
  | "TAXONOMY"
  | "AUDIT"
  | "PRIVACY";

interface AdminMe {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  mfaEnabled: boolean;
  mfaVerified: boolean;
  stepUpValid: boolean;
}

async function adminFetch(url: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (init?.method && init.method !== "GET") {
    headers.set("X-Admin-CSRF", "1");
    if (!headers.has("Content-Type") && typeof init.body === "string") {
      headers.set("Content-Type", "application/json");
    }
  }
  return fetch(url, { ...init, headers });
}

export default function AdminConsolePage() {
  const locale = useLocale();
  const router = useRouter();
  const [me, setMe] = useState<AdminMe | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>("OVERVIEW");
  const [msg, setMsg] = useState<string | null>(null);
  const [stepUpPrompt, setStepUpPrompt] = useState(false);
  const [stepUpCode, setStepUpCode] = useState("");

  // Overview + Health
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);

  // Users, invites, approvals
  const [users, setUsers] = useState<Array<{ id: string; email: string; fullName: string; status: string; mfaEnabled: boolean; roles: Array<{ role: string }> }>>([]);
  const [invitations, setInvitations] = useState<Array<{ id: string; email: string; fullName: string; role: string; acceptedAt: string | null; revokedAt: string | null }>>([]);
  const [approvals, setApprovals] = useState<Array<{ id: string; actionType: string; targetType: string; targetId: string; requesterId: string; payloadJson: string }>>([]);
  const [invEmail, setInvEmail] = useState("");
  const [invName, setInvName] = useState("");
  const [invRole, setInvRole] = useState("VERIFIER");

  // Moderation
  const [modQueue, setModQueue] = useState<Array<{ id: string; listingId: string; title: string; status: string }>>([]);

  // Verification
  const [verCases, setVerCases] = useState<Array<{ id: string; targetLevel: string; status: string; requester: { fullName: string; cnicMasked: string | null }; evidences: Array<{ id: string; docType: string; storageKey: string }> }>>([]);
  const [verForbidden, setVerForbidden] = useState<string | null>(null);

  // Finance
  const [financeData, setFinanceData] = useState<{
    invoices: Array<{ id: string; invoiceNumber: string; purpose: string; totalRupees: number; status: string; payments: Array<{ id: string; gateway: string; status: string; capturedRupees: number; refundedRupees: number; bankReference?: string | null }> }>;
    pendingRefundApprovals: Array<{ id: string; targetId: string; payloadJson: string; requesterId: string }>;
  } | null>(null);
  const [finForbidden, setFinForbidden] = useState<string | null>(null);
  const [refundAmt, setRefundAmt] = useState("1000");

  // Support
  const [tickets, setTickets] = useState<Array<{ id: string; ticketCode: string; subject: string; priority: string; status: string; slaDueAt: string; requester: { fullName: string; email: string }; messages: Array<{ id: string; body: string }> }>>([]);
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  // CMS
  const [cmsItems, setCmsItems] = useState<Array<{ id: string; type: string; slug: string; title: string; body: string; status: string; revisions: Array<{ id: string; versionNum: number; title: string }> }>>([]);
  const [cmsType, setCmsType] = useState("NEWS");
  const [cmsSlug, setCmsSlug] = useState("");
  const [cmsTitle, setCmsTitle] = useState("");
  const [cmsBody, setCmsBody] = useState("");
  const [cmsStatus, setCmsStatus] = useState("DRAFT");

  // Taxonomy
  const [locations, setLocations] = useState<Array<{ id: string; level: string; name: string; slug: string }>>([]);
  const [taxonomy, setTaxonomy] = useState<Array<{ id: string; kind: string; code: string; labelEn: string; active: boolean }>>([]);
  const [locName, setLocName] = useState("");
  const [locSlug, setLocSlug] = useState("");

  // Audit & Privacy
  const [auditData, setAuditData] = useState<{ logs: Array<{ id: string; seq: number; action: string; resourceType: string; resourceId: string; entryHash: string; createdAt: string }>; chain: { valid: boolean; checkedCount: number; brokenAtSeq?: number } } | null>(null);
  const [privacyData, setPrivacyData] = useState<{ exports: Array<{ id: string; userId: string; status: string }>; deletions: Array<{ id: string; userId: string; status: string; reason: string | null }>; legalHolds: Array<{ id: string; targetType: string; targetId: string; reason: string; active: boolean }> } | null>(null);
  const [holdTargetId, setHoldTargetId] = useState("");
  const [holdReason, setHoldReason] = useState("");

  // Config
  const [taxRateInput, setTaxRateInput] = useState("16");

  const handleApiFailure = useCallback((json: { error?: { code?: string; message?: string } }) => {
    if (json?.error?.code === "STEP_UP_REQUIRED") {
      setStepUpPrompt(true);
    }
    setMsg(json?.error?.message || "Operation failed");
  }, []);

  const loadTabData = useCallback(async (activeTab: AdminTab, userRoles: string[]) => {
    if (activeTab === "OVERVIEW") {
      const [ovRes, hRes] = await Promise.all([
        adminFetch("/api/admin/v1/overview"),
        adminFetch("/api/admin/v1/health"),
      ]);
      if (ovRes.ok) setOverview((await ovRes.json()).data);
      if (hRes.ok) setHealth((await hRes.json()).data);
    } else if (activeTab === "USERS") {
      const [uRes, iRes, aRes] = await Promise.all([
        adminFetch("/api/admin/v1/users"),
        adminFetch("/api/admin/v1/invitations"),
        adminFetch("/api/admin/v1/approvals"),
      ]);
      if (uRes.ok) setUsers((await uRes.json()).data ?? []);
      if (iRes.ok) setInvitations((await iRes.json()).data ?? []);
      if (aRes.ok) setApprovals((await aRes.json()).data ?? []);
    } else if (activeTab === "MODERATION") {
      const res = await adminFetch("/api/admin/v1/moderation");
      if (res.ok) setModQueue((await res.json()).data ?? []);
    } else if (activeTab === "VERIFICATION") {
      setVerForbidden(null);
      const res = await adminFetch("/api/admin/v1/verification");
      if (res.status === 403) {
        setVerForbidden("SRS §30 Access Matrix: Verification evidence & case review require VERIFIER or COMPLIANCE role (Super Admin cannot bypass).");
      } else if (res.ok) {
        setVerCases((await res.json()).data ?? []);
      }
    } else if (activeTab === "FINANCE") {
      setFinForbidden(null);
      const res = await adminFetch("/api/admin/v1/finance");
      if (res.status === 403) {
        setFinForbidden("SRS §30 Access Matrix: Financial reports and refunds require FINANCE role (Super Admin restricted).");
      } else if (res.ok) {
        setFinanceData((await res.json()).data);
      }
    } else if (activeTab === "SUPPORT") {
      const res = await adminFetch("/api/admin/v1/support");
      if (res.ok) setTickets((await res.json()).data ?? []);
    } else if (activeTab === "CMS") {
      const res = await adminFetch("/api/admin/v1/cms");
      if (res.ok) setCmsItems((await res.json()).data ?? []);
    } else if (activeTab === "CONFIG") {
      const res = await adminFetch("/api/admin/v1/overview");
      if (res.ok) setOverview((await res.json()).data);
    } else if (activeTab === "TAXONOMY") {
      const res = await adminFetch("/api/admin/v1/taxonomy");
      if (res.ok) {
        const d = (await res.json()).data;
        setLocations(d.locations ?? []);
        setTaxonomy(d.taxonomy ?? []);
      }
    } else if (activeTab === "AUDIT") {
      const res = await adminFetch("/api/admin/v1/audit");
      if (res.ok) setAuditData((await res.json()).data);
    } else if (activeTab === "PRIVACY") {
      const res = await adminFetch("/api/admin/v1/privacy");
      if (res.ok) setPrivacyData((await res.json()).data);
    }
    void userRoles;
  }, []);

  const boot = useCallback(async () => {
    setAuthError(null);
    const meRes = await adminFetch("/api/admin/v1/auth/me");
    if (!meRes.ok) {
      setAuthError("Admin authentication with TOTP MFA is required.");
      return;
    }
    const meJson = await meRes.json();
    const u: AdminMe = meJson.data;
    setMe(u);
    if (!u.mfaVerified) {
      setAuthError("Mandatory MFA verification is not complete for this session.");
      return;
    }
    // Choose an appropriate default tab based on role
    const defaultTab: AdminTab = u.roles.includes("FINANCE") && !u.roles.includes("ADMIN")
      ? "FINANCE"
      : u.roles.includes("VERIFIER") && !u.roles.includes("ADMIN")
        ? "VERIFICATION"
        : u.roles.includes("SUPPORT") && !u.roles.includes("ADMIN")
          ? "SUPPORT"
          : u.roles.includes("CMS_EDITOR") && !u.roles.includes("ADMIN")
            ? "CMS"
            : u.roles.includes("AUDITOR") && !u.roles.includes("ADMIN")
              ? "AUDIT"
              : "OVERVIEW";
    setTab(defaultTab);
    await loadTabData(defaultTab, u.roles);
  }, [loadTabData]);

  useEffect(() => {
    boot();
  }, [boot]);

  async function switchTab(next: AdminTab) {
    setTab(next);
    setMsg(null);
    if (me) await loadTabData(next, me.roles);
  }

  async function submitStepUp(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch("/api/admin/v1/auth/mfa", {
      method: "POST",
      body: JSON.stringify({ action: "STEP_UP", code: stepUpCode }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error?.message || "Step-up failed");
      return;
    }
    setStepUpPrompt(false);
    setStepUpCode("");
    setMsg("Step-up MFA verified for 15 minutes. Retry your action.");
    if (me) setMe({ ...me, stepUpValid: true });
  }

  async function handleLogout() {
    await adminFetch("/api/admin/v1/auth/logout", { method: "POST" });
    router.push(`/${locale}/admin/login`);
    router.refresh();
  }

  if (authError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Card>
          <CardHeader><CardTitle>Admin Surface Authentication</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-slate-600">{authError}</p>
            <Link
              href={`/${locale}/admin/login`}
              className="inline-block rounded-lg bg-[#0B4F3E] px-5 py-2 text-xs font-semibold text-white"
            >
              Sign In on Admin Surface
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!me) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-500">Loading admin console...</div>;
  }

  const tabs: AdminTab[] = [
    "OVERVIEW",
    "USERS",
    "MODERATION",
    "VERIFICATION",
    "FINANCE",
    "SUPPORT",
    "CMS",
    "CONFIG",
    "TAXONOMY",
    "AUDIT",
    "PRIVACY",
  ];

  const ovStats = (overview?.stats as Record<string, number> | undefined) ?? {};
  const ovFlags = (overview?.flags as Array<{ key: string; enabled: boolean; description: string }> | undefined) ?? [];
  const ovPackages = (overview?.packages as Array<{ id: string; code: string; name: string; monthlyRupees: number; listingQuota: number; promoCredits: number }> | undefined) ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Admin &amp; Staff Operations</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-600">{me.email}</span>
            {me.roles.map((r) => <Badge key={r} variant="emerald">{r}</Badge>)}
            <Badge variant={me.stepUpValid ? "blue" : "gold"}>
              <Lock className="h-3 w-3" aria-hidden="true" />
              {me.stepUpValid ? "Step-Up Active" : "Step-Up Required for Sensitive Actions"}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setStepUpPrompt(true)}>
            Verify Step-Up MFA
          </Button>
          <Button size="sm" variant="outline" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-950">
          {msg}
        </div>
      )}

      {stepUpPrompt && (
        <Card className="border-amber-300 bg-amber-50">
          <CardHeader><CardTitle className="text-sm">MFA Step-Up Verification Required</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submitStepUp} className="flex flex-wrap gap-2">
              <Input
                className="w-48 bg-white"
                value={stepUpCode}
                onChange={(e) => setStepUpCode(e.target.value)}
                placeholder="6-digit TOTP code"
                required
              />
              <Button type="submit" size="sm">Verify Step-Up</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setStepUpPrompt(false)}>Cancel</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <Button key={t} size="sm" variant={tab === t ? "primary" : "ghost"} onClick={() => switchTab(t)}>
            {t}
          </Button>
        ))}
      </div>

      {tab === "OVERVIEW" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-5">
            <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Users</p><p className="font-display text-2xl font-bold">{ovStats.usersCount ?? 0}</p></CardContent></Card>
            <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Total Listings</p><p className="font-display text-2xl font-bold">{ovStats.listingsCount ?? 0}</p></CardContent></Card>
            <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Published</p><p className="font-display text-2xl font-bold text-[#0B4F3E]">{ovStats.publishedCount ?? 0}</p></CardContent></Card>
            <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Moderation Queue</p><p className="font-display text-2xl font-bold text-[#C4872C]">{ovStats.moderationPending ?? 0}</p></CardContent></Card>
            <Card><CardContent className="py-4"><p className="text-xs text-slate-500">Open Fraud Reports</p><p className="font-display text-2xl font-bold text-red-600">{ovStats.openFraudReports ?? 0}</p></CardContent></Card>
          </div>
          {health && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>System Health &amp; Integrations</CardTitle>
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await adminFetch("/api/admin/v1/jobs/tick", { method: "POST" });
                    const j = await res.json();
                    if (!res.ok) handleApiFailure(j);
                    else {
                      setMsg(`Jobs tick executed: ${JSON.stringify(j.data)}`);
                      loadTabData("OVERVIEW", me.roles);
                    }
                  }}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" /> Run Jobs Tick
                </Button>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                <p>Surface: <strong>{String(health.surface)}</strong> &bull; DB Latency: <strong>{String(health.dbLatencyMs)} ms</strong></p>
                <p>Integrations: <code className="bg-slate-100 px-1.5 py-0.5 rounded">{JSON.stringify(health.integrations)}</code></p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {tab === "USERS" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Invite Staff Member</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await adminFetch("/api/admin/v1/invitations", {
                    method: "POST",
                    body: JSON.stringify({ email: invEmail, fullName: invName, role: invRole }),
                  });
                  const j = await res.json();
                  if (!res.ok) handleApiFailure(j);
                  else {
                    setMsg(`Invitation result: ${j.data.status}`);
                    setInvEmail("");
                    setInvName("");
                    loadTabData("USERS", me.roles);
                  }
                }}
                className="space-y-2.5"
              >
                <Input value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Full Name" required />
                <Input type="email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="Staff Email" required />
                <Select value={invRole} onChange={(e) => setInvRole(e.target.value)}>
                  <option value="VERIFIER">Verification Officer</option>
                  <option value="FINANCE">Finance Officer</option>
                  <option value="SUPPORT">Support Officer</option>
                  <option value="CMS_EDITOR">CMS Editor</option>
                  <option value="COMPLIANCE">Compliance Officer</option>
                  <option value="AUDITOR">Auditor</option>
                  <option value="ADMIN">Super Admin</option>
                </Select>
                <Button type="submit" size="sm">Send Staff Invitation</Button>
              </form>
              <div className="space-y-1.5 pt-2 text-xs">
                <p className="font-semibold text-slate-700">Invitations ({invitations.length})</p>
                {invitations.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                    <span>{inv.email} ({inv.role})</span>
                    <Badge variant={inv.acceptedAt ? "emerald" : inv.revokedAt ? "red" : "gold"}>
                      {inv.acceptedAt ? "ACCEPTED" : inv.revokedAt ? "REVOKED" : "PENDING"}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Pending Dual Approvals ({approvals.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {approvals.length === 0 ? (
                <p className="text-slate-500">No pending dual-approval requests.</p>
              ) : (
                approvals.map((a) => (
                  <div key={a.id} className="rounded border border-slate-200 p-2.5 space-y-2">
                    <div className="flex justify-between font-semibold">
                      <span>{a.actionType}</span>
                      <span className="font-mono text-slate-500">{a.targetId}</span>
                    </div>
                    <p className="text-slate-600 truncate">{a.payloadJson}</p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={async () => {
                          const res = await adminFetch("/api/admin/v1/approvals", {
                            method: "POST",
                            body: JSON.stringify({ approvalRequestId: a.id, decision: "APPROVE" }),
                          });
                          const j = await res.json();
                          if (!res.ok) handleApiFailure(j);
                          else {
                            setMsg(`Approval ${a.id}: ${j.data.status}`);
                            loadTabData("USERS", me.roles);
                          }
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          const res = await adminFetch("/api/admin/v1/approvals", {
                            method: "POST",
                            body: JSON.stringify({ approvalRequestId: a.id, decision: "REJECT", reason: "Rejected by reviewer" }),
                          });
                          const j = await res.json();
                          if (!res.ok) handleApiFailure(j);
                          else loadTabData("USERS", me.roles);
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Registered Accounts ({users.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {users.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold text-slate-900">{u.fullName} ({u.email})</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge variant={u.status === "ACTIVE" ? "emerald" : "red"}>{u.status}</Badge>
                      {u.roles.map((r, i) => <Badge key={i} variant="blue">{r.role}</Badge>)}
                      <Badge variant="slate">{u.mfaEnabled ? "MFA On" : "No MFA"}</Badge>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={u.status === "ACTIVE" ? "danger" : "outline"}
                      onClick={async () => {
                        const nextStatus = u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
                        const res = await adminFetch("/api/admin/v1/users", {
                          method: "PATCH",
                          body: JSON.stringify({ userId: u.id, status: nextStatus, reason: "Admin status action" }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("USERS", me.roles);
                      }}
                    >
                      {u.status === "ACTIVE" ? "Suspend" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "MODERATION" && (
        <Card>
          <CardHeader><CardTitle>Listing Moderation Queue ({modQueue.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {modQueue.length === 0 ? (
              <p className="text-slate-500">No listings awaiting moderation.</p>
            ) : (
              modQueue.map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold">{l.listingId} — {l.title}</p>
                    <Badge variant="gold">{l.status}</Badge>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={async () => {
                        const res = await adminFetch("/api/admin/v1/moderation", {
                          method: "POST",
                          body: JSON.stringify({ listingId: l.id, decision: "APPROVE", reason: "Approved by moderator" }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("MODERATION", me.roles);
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        const res = await adminFetch("/api/admin/v1/moderation", {
                          method: "POST",
                          body: JSON.stringify({ listingId: l.id, decision: "REJECT", reason: "Incomplete or non-compliant details" }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("MODERATION", me.roles);
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "VERIFICATION" && (
        <Card>
          <CardHeader><CardTitle>Verification Officer Queue</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-xs">
            {verForbidden ? (
              <p className="rounded bg-amber-50 p-3 text-amber-900">{verForbidden}</p>
            ) : verCases.length === 0 ? (
              <p className="text-slate-500">No verification cases submitted yet.</p>
            ) : (
              verCases.map((c) => (
                <div key={c.id} className="rounded border border-slate-200 p-3 space-y-2">
                  <div className="flex justify-between">
                    <Badge variant="blue">{c.targetLevel}</Badge>
                    <Badge variant="emerald">{c.status}</Badge>
                  </div>
                  <p className="font-semibold">{c.requester.fullName} {c.requester.cnicMasked ? `(${c.requester.cnicMasked})` : ""}</p>
                  <div className="flex flex-wrap gap-2">
                    {c.evidences.map((ev) => (
                      <a
                        key={ev.id}
                        href={`/api/admin/v1/${ev.storageKey.startsWith("private/") ? `media/${ev.storageKey}` : ev.storageKey}`}
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-[#0B4F3E]"
                      >
                        View {ev.docType} Evidence
                      </a>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={async () => {
                        const res = await adminFetch(`/api/admin/v1/verification/${c.id}/decide`, {
                          method: "POST",
                          body: JSON.stringify({ decision: "APPROVE_BADGE", notes: "Documents reviewed" }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("VERIFICATION", me.roles);
                      }}
                    >
                      Grant Badge
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const res = await adminFetch(`/api/admin/v1/verification/${c.id}/decide`, {
                          method: "POST",
                          body: JSON.stringify({ decision: "REQUEST_EVIDENCE", notes: "Additional clarity required" }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("VERIFICATION", me.roles);
                      }}
                    >
                      Request Evidence
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        const res = await adminFetch(`/api/admin/v1/verification/${c.id}/decide`, {
                          method: "POST",
                          body: JSON.stringify({ decision: "REJECT", notes: "Verification rejected" }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("VERIFICATION", me.roles);
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "FINANCE" && (
        <Card>
          <CardHeader><CardTitle>Finance, Manual Bank Verification &amp; Dual-Approval Refunds</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-xs">
            {finForbidden ? (
              <p className="rounded bg-amber-50 p-3 text-amber-900">{finForbidden}</p>
            ) : !financeData ? (
              <p className="text-slate-500">Loading finance records...</p>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <label className="font-medium">Refund Amount (PKR):</label>
                  <Input className="w-36" type="number" value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} />
                </div>

                {financeData.pendingRefundApprovals.length > 0 && (
                  <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-3">
                    <p className="font-semibold">Pending Refund Dual Approvals ({financeData.pendingRefundApprovals.length})</p>
                    {financeData.pendingRefundApprovals.map((pa) => (
                      <div key={pa.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-white p-2 border border-amber-200">
                        <span>{pa.payloadJson}</span>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={async () => {
                              const res = await adminFetch("/api/admin/v1/approvals", {
                                method: "POST",
                                body: JSON.stringify({ approvalRequestId: pa.id, decision: "APPROVE" }),
                              });
                              const j = await res.json();
                              if (!res.ok) handleApiFailure(j);
                              else loadTabData("FINANCE", me.roles);
                            }}
                          >
                            Approve Refund
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={async () => {
                              const res = await adminFetch("/api/admin/v1/approvals", {
                                method: "POST",
                                body: JSON.stringify({ approvalRequestId: pa.id, decision: "REJECT", reason: "Finance declined" }),
                              });
                              const j = await res.json();
                              if (!res.ok) handleApiFailure(j);
                              else loadTabData("FINANCE", me.roles);
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {financeData.invoices.length === 0 ? (
                  <p className="text-slate-500">No invoices recorded yet.</p>
                ) : (
                  financeData.invoices.map((inv) => (
                    <div key={inv.id} className="rounded border border-slate-200 p-3 space-y-2">
                      <div className="flex justify-between font-semibold">
                        <span>{inv.invoiceNumber} — {inv.purpose}</span>
                        <span>PKR {inv.totalRupees.toLocaleString()} ({inv.status})</span>
                      </div>
                      {inv.payments.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2">
                          <span>
                            {p.gateway} &bull; {p.status} &bull; Captured PKR {p.capturedRupees.toLocaleString()} &bull; Refunded PKR {p.refundedRupees.toLocaleString()}
                            {p.bankReference ? ` • Ref: ${p.bankReference}` : ""}
                          </span>
                          <div className="flex gap-2">
                            {p.status === "PENDING_VERIFICATION" && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    const res = await adminFetch("/api/admin/v1/finance", {
                                      method: "POST",
                                      body: JSON.stringify({ paymentId: p.id, decision: "APPROVE" }),
                                    });
                                    const j = await res.json();
                                    if (!res.ok) handleApiFailure(j);
                                    else loadTabData("FINANCE", me.roles);
                                  }}
                                >
                                  Verify Bank Transfer
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={async () => {
                                    const res = await adminFetch("/api/admin/v1/finance", {
                                      method: "POST",
                                      body: JSON.stringify({ paymentId: p.id, decision: "REJECT", reason: "Receipt mismatch" }),
                                    });
                                    const j = await res.json();
                                    if (!res.ok) handleApiFailure(j);
                                    else loadTabData("FINANCE", me.roles);
                                  }}
                                >
                                  Reject
                                </Button>
                              </>
                            )}
                            {p.status === "CAPTURED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  const res = await adminFetch("/api/admin/v1/refunds", {
                                    method: "POST",
                                    body: JSON.stringify({ paymentId: p.id, amountRupees: Number(refundAmt), reason: "Finance refund request" }),
                                  });
                                  const j = await res.json();
                                  if (!res.ok) handleApiFailure(j);
                                  else {
                                    setMsg(`Refund status: ${j.data.status}`);
                                    loadTabData("FINANCE", me.roles);
                                  }
                                }}
                              >
                                Request Refund
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "SUPPORT" && (
        <div className="space-y-3">
          {tickets.length === 0 ? (
            <Card><CardContent className="py-8 text-xs text-slate-500">No support tickets in queue.</CardContent></Card>
          ) : (
            tickets.map((t) => (
              <Card key={t.id}>
                <CardHeader className="flex flex-row items-center justify-between py-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#0B4F3E]">{t.ticketCode}</span>
                    <CardTitle className="text-sm">{t.subject}</CardTitle>
                    <p className="text-xs text-slate-500">{t.requester.fullName} ({t.requester.email}) &bull; SLA Due: {formatKarachiDateTime(t.slaDueAt)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant="gold">{t.priority}</Badge>
                    <Badge variant="emerald">{t.status}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {t.messages.map((m) => (
                    <p key={m.id} className="rounded bg-slate-50 p-2">{m.body}</p>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Input
                      className="flex-1"
                      value={replyMap[t.id] ?? ""}
                      onChange={(e) => setReplyMap((p) => ({ ...p, [t.id]: e.target.value }))}
                      placeholder="Reply..."
                    />
                    <Button
                      size="sm"
                      onClick={async () => {
                        await adminFetch("/api/admin/v1/support", {
                          method: "PATCH",
                          body: JSON.stringify({ ticketId: t.id, status: "IN_PROGRESS", replyBody: replyMap[t.id] }),
                        });
                        setReplyMap((p) => ({ ...p, [t.id]: "" }));
                        loadTabData("SUPPORT", me.roles);
                      }}
                    >
                      Reply
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await adminFetch("/api/admin/v1/support", {
                          method: "PATCH",
                          body: JSON.stringify({ ticketId: t.id, status: "RESOLVED" }),
                        });
                        loadTabData("SUPPORT", me.roles);
                      }}
                    >
                      Resolve
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "CMS" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Create / Update CMS Content</CardTitle></CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await adminFetch("/api/admin/v1/cms", {
                    method: "POST",
                    body: JSON.stringify({ type: cmsType, slug: cmsSlug, title: cmsTitle, body: cmsBody, status: cmsStatus }),
                  });
                  const j = await res.json();
                  if (!res.ok) handleApiFailure(j);
                  else {
                    setCmsSlug("");
                    setCmsTitle("");
                    setCmsBody("");
                    loadTabData("CMS", me.roles);
                  }
                }}
                className="space-y-3"
              >
                <Select value={cmsType} onChange={(e) => setCmsType(e.target.value)}>
                  <option value="NEWS">News</option>
                  <option value="BLOG">Blog</option>
                  <option value="AREA_GUIDE">Area Guide</option>
                  <option value="FAQ">FAQ</option>
                  <option value="LEGAL">Legal Draft</option>
                </Select>
                <Input value={cmsSlug} onChange={(e) => setCmsSlug(e.target.value)} placeholder="url-slug" required />
                <Input value={cmsTitle} onChange={(e) => setCmsTitle(e.target.value)} placeholder="Title" required />
                <Textarea value={cmsBody} onChange={(e) => setCmsBody(e.target.value)} placeholder="Content body..." required />
                <Select value={cmsStatus} onChange={(e) => setCmsStatus(e.target.value)}>
                  <option value="DRAFT">Draft</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="PUBLISHED">Published</option>
                </Select>
                <Button type="submit" size="sm">Save CMS Item</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>CMS Items &amp; Revisions ({cmsItems.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {cmsItems.map((c) => (
                <div key={c.id} className="rounded border border-slate-200 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{c.title} (/{c.slug})</span>
                    <Badge variant="emerald">{c.status}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {c.status !== "PUBLISHED" && (
                      <Button
                        size="sm"
                        onClick={async () => {
                          await adminFetch("/api/admin/v1/cms", {
                            method: "POST",
                            body: JSON.stringify({ action: "APPROVE_PUBLISH", contentId: c.id }),
                          });
                          loadTabData("CMS", me.roles);
                        }}
                      >
                        Approve &amp; Publish
                      </Button>
                    )}
                    {c.revisions[1] && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await adminFetch("/api/admin/v1/cms", {
                            method: "POST",
                            body: JSON.stringify({ action: "ROLLBACK", contentId: c.id, revisionId: c.revisions[1]!.id }),
                          });
                          loadTabData("CMS", me.roles);
                        }}
                      >
                        Rollback to v{c.revisions[1]!.versionNum}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "CONFIG" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Feature Flags</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {ovFlags.map((f) => (
                <div key={f.key} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                  <div>
                    <p className="font-mono font-semibold">{f.key}</p>
                    <p className="text-slate-500">{f.description}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={f.enabled ? "primary" : "outline"}
                    onClick={async () => {
                      const res = await adminFetch("/api/admin/v1/config", {
                        method: "POST",
                        body: JSON.stringify({ kind: "FLAG", key: f.key, enabled: !f.enabled, description: f.description }),
                      });
                      const j = await res.json();
                      if (!res.ok) handleApiFailure(j);
                      else loadTabData("CONFIG", me.roles);
                    }}
                  >
                    {f.enabled ? "Enabled" : "Disabled"}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Packages &amp; Tax Rate</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <label>Billing Tax (%):</label>
                <Input className="w-24" value={taxRateInput} onChange={(e) => setTaxRateInput(e.target.value)} />
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await adminFetch("/api/admin/v1/config", {
                      method: "POST",
                      body: JSON.stringify({ key: "billing_tax_pct", category: "TAX", value: { pct: Number(taxRateInput) } }),
                    });
                    const j = await res.json();
                    if (!res.ok) handleApiFailure(j);
                    else setMsg("Billing tax rate updated.");
                  }}
                >
                  Save Tax %
                </Button>
              </div>
              {ovPackages.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                  <span><strong>{p.name}</strong> ({p.code}) — PKR {p.monthlyRupees.toLocaleString()}/mo &bull; {p.listingQuota} listings</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "TAXONOMY" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Add City / Locality Node</CardTitle></CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await adminFetch("/api/admin/v1/taxonomy", {
                    method: "POST",
                    body: JSON.stringify({ kind: "LOCATION", level: "LOCALITY", name: locName, slug: locSlug }),
                  });
                  const j = await res.json();
                  if (!res.ok) handleApiFailure(j);
                  else {
                    setLocName("");
                    setLocSlug("");
                    loadTabData("TAXONOMY", me.roles);
                  }
                }}
                className="space-y-2.5"
              >
                <Input value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="Location Name" required />
                <Input value={locSlug} onChange={(e) => setLocSlug(e.target.value)} placeholder="location-slug" required />
                <Button type="submit" size="sm">Add Location</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Reference Locations ({locations.length}) &amp; Taxonomy ({taxonomy.length})</CardTitle></CardHeader>
            <CardContent className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
              {locations.map((l) => (
                <div key={l.id} className="flex justify-between rounded bg-slate-50 p-2">
                  <span>{l.name}</span>
                  <Badge variant="slate">{l.level}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "AUDIT" && auditData && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Hash-Chained Audit Log Viewer</CardTitle>
            <Badge variant={auditData.chain.valid ? "emerald" : "red"}>
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {auditData.chain.valid ? `VERIFIED (${auditData.chain.checkedCount} entries)` : `BROKEN AT #${auditData.chain.brokenAtSeq}`}
            </Badge>
          </CardHeader>
          <CardContent className="max-h-96 overflow-y-auto space-y-1.5 text-[11px]">
            {auditData.logs.map((l) => (
              <div key={l.id} className="rounded border border-slate-100 bg-slate-50 p-2">
                <div className="flex justify-between font-semibold">
                  <span>#{l.seq} {l.action} ({l.resourceType})</span>
                  <span>{formatKarachiDateTime(l.createdAt)}</span>
                </div>
                <p className="font-mono text-[10px] text-slate-500 truncate">hash: {l.entryHash}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "PRIVACY" && privacyData && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Create Legal Hold</CardTitle></CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await adminFetch("/api/admin/v1/privacy", {
                    method: "POST",
                    body: JSON.stringify({ action: "CREATE_HOLD", targetType: "USER", targetId: holdTargetId, reason: holdReason }),
                  });
                  const j = await res.json();
                  if (!res.ok) handleApiFailure(j);
                  else {
                    setHoldTargetId("");
                    setHoldReason("");
                    loadTabData("PRIVACY", me.roles);
                  }
                }}
                className="space-y-2.5"
              >
                <Input value={holdTargetId} onChange={(e) => setHoldTargetId(e.target.value)} placeholder="Target User / Entity ID" required />
                <Input value={holdReason} onChange={(e) => setHoldReason(e.target.value)} placeholder="Legal hold reason" required />
                <Button type="submit" size="sm">Apply Legal Hold</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Active Legal Holds &amp; Requests</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {privacyData.legalHolds.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                  <span>{h.targetType}:{h.targetId} — {h.reason}</span>
                  {h.active ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const res = await adminFetch("/api/admin/v1/privacy", {
                          method: "POST",
                          body: JSON.stringify({ action: "RELEASE_HOLD", holdId: h.id }),
                        });
                        const j = await res.json();
                        if (!res.ok) handleApiFailure(j);
                        else loadTabData("PRIVACY", me.roles);
                      }}
                    >
                      Release
                    </Button>
                  ) : (
                    <Badge variant="slate">RELEASED</Badge>
                  )}
                </div>
              ))}
              <p className="pt-2 font-semibold">Exports: {privacyData.exports.length} &bull; Deletions: {privacyData.deletions.length}</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
