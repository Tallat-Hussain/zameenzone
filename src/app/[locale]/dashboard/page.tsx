"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LogOut, Shield, Download, Trash2, Bell } from "lucide-react";

type Tab =
  | "OVERVIEW"
  | "MY_LISTINGS"
  | "MESSAGES"
  | "VISITS"
  | "OFFERS"
  | "VERIFICATION"
  | "PROFILE"
  | "SECURITY"
  | "PRIVACY";

interface ProfileData {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  mfaEnabled: boolean;
  verificationLevel: number;
  cnicMasked: string | null;
  roles: Array<{ role: string; organizationId: string | null; organizationName: string | null }>;
  profile: {
    city: string | null;
    bio: string | null;
    whatsappNumber: string | null;
    showPhonePublic: boolean;
    showEmailPublic: boolean;
  } | null;
  preferences: {
    areaUnit: string;
    marlaSqFt: number;
    locale: string;
    emailAlertsOptIn: boolean;
    smsAlertsOptIn: boolean;
    whatsappOptIn: boolean;
  } | null;
}

interface VerCase {
  id: string;
  targetLevel: string;
  status: string;
  notes: string | null;
  listing: { id: string; listingCode: string; title: string } | null;
  createdAt: string;
}

export default function CustomerDashboardPage() {
  const locale = useLocale();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("OVERVIEW");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState<Array<{ id: string; listingId: string; title: string; priceFormatted: string }>>([]);
  const [savedSearches, setSavedSearches] = useState<Array<{ id: string; name: string; criteriaJson: string }>>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; body: string; readAt: string | null }>>([]);
  const [myListings, setMyListings] = useState<Array<{ id: string; listingId: string; title: string; status: string; priceFormatted: string }>>([]);
  const [verCases, setVerCases] = useState<VerCase[]>([]);
  const [conversations, setConversations] = useState<
    Array<{
      id: string;
      subject: string;
      userA: { fullName: string };
      userB: { fullName: string };
      messages: Array<{ id: string; body: string; senderId: string; createdAt: string }>;
    }>
  >([]);
  const [appointments, setAppointments] = useState<
    Array<{ id: string; status: string; mode: string; scheduledFor: string; listing: { title: string }; hostId: string }>
  >([]);
  const [offers, setOffers] = useState<
    Array<{ id: string; status: string; amountRupees: number; isBinding: boolean; listing: { title: string; authorId?: string }; buyerId: string }>
  >([]);
  const [sessionsData, setSessionsData] = useState<{
    currentSessionId: string;
    sessions: Array<{ id: string; ipAddress: string | null; deviceLabel: string | null; suspicious: boolean; lastSeenAt: string }>;
    loginHistory: Array<{ id: string; ipAddress: string | null; success: boolean; suspicious: boolean; reason: string | null; createdAt: string }>;
  } | null>(null);

  const [replyText, setReplyText] = useState("");
  const [activeConvId, setActiveConvId] = useState("");
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaQr, setMfaQr] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  // Password change state
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Profile & preferences state
  const [fullNameInput, setFullNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [whatsappInput, setWhatsappInput] = useState("");
  const [cityInput, setCityInput] = useState("");
  const [bioInput, setBioInput] = useState("");
  const [showPhonePublic, setShowPhonePublic] = useState(false);
  const [showEmailPublic, setShowEmailPublic] = useState(false);
  const [areaUnitPref, setAreaUnitPref] = useState("MARLA");
  const [marlaPref, setMarlaPref] = useState(225);
  const [emailAlertsOptIn, setEmailAlertsOptIn] = useState(true);
  const [smsAlertsOptIn, setSmsAlertsOptIn] = useState(true);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);

  // Verification submission state
  const [verListingId, setVerListingId] = useState("");
  const [verLevel, setVerLevel] = useState("IDENTITY_VERIFIED");
  const [verDocType, setVerDocType] = useState("CNIC");
  const [verSummary, setVerSummary] = useState("");

  const [exportJson, setExportJson] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const sessRes = await fetch("/api/v1/auth/session");
    const sess = sessRes.ok ? await sessRes.json() : null;
    if (!sess?.data?.authenticated) {
      setProfile(null);
      setLoading(false);
      return;
    }

    const meRes = await fetch("/api/v1/users/me");
    if (!meRes.ok) {
      setLoading(false);
      return;
    }
    const meJson = await meRes.json();
    const p: ProfileData = meJson.data;
    setProfile(p);
    setFullNameInput(p.fullName);
    setPhoneInput(p.phone ?? "");
    setWhatsappInput(p.profile?.whatsappNumber ?? "");
    setCityInput(p.profile?.city ?? "");
    setBioInput(p.profile?.bio ?? "");
    setShowPhonePublic(Boolean(p.profile?.showPhonePublic));
    setShowEmailPublic(Boolean(p.profile?.showEmailPublic));
    setAreaUnitPref(p.preferences?.areaUnit ?? "MARLA");
    setMarlaPref(p.preferences?.marlaSqFt ?? 225);
    setEmailAlertsOptIn(p.preferences?.emailAlertsOptIn ?? true);
    setSmsAlertsOptIn(p.preferences?.smsAlertsOptIn ?? true);
    setWhatsappOptIn(p.preferences?.whatsappOptIn ?? false);

    const [favRes, ssRes, notifRes, msgRes, apptRes, offRes, sessListRes, lstRes, verRes] = await Promise.all([
      fetch("/api/v1/favorites"),
      fetch("/api/v1/saved-searches"),
      fetch("/api/v1/notifications"),
      fetch("/api/v1/messages"),
      fetch("/api/v1/appointments"),
      fetch("/api/v1/offers"),
      fetch("/api/v1/auth/sessions"),
      fetch("/api/v1/listings?scope=mine"),
      fetch("/api/v1/verification"),
    ]);

    if (favRes.ok) setFavorites((await favRes.json()).data.favorites ?? []);
    if (ssRes.ok) setSavedSearches((await ssRes.json()).data ?? []);
    if (notifRes.ok) setNotifications((await notifRes.json()).data ?? []);
    if (msgRes.ok) {
      const convs = (await msgRes.json()).data ?? [];
      setConversations(convs);
      if (convs[0]) setActiveConvId(convs[0].id);
    }
    if (apptRes.ok) setAppointments((await apptRes.json()).data ?? []);
    if (offRes.ok) setOffers((await offRes.json()).data ?? []);
    if (sessListRes.ok) setSessionsData((await sessListRes.json()).data ?? null);
    if (lstRes.ok) setMyListings((await lstRes.json()).data.items ?? []);
    if (verRes.ok) setVerCases((await verRes.json()).data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push(`/${locale}/login`);
    router.refresh();
  }

  async function listingAction(id: string, kind: "SUBMIT" | "SOLD_RENTED" | "WITHDRAWN") {
    const res =
      kind === "SUBMIT"
        ? await fetch(`/api/v1/listings/${id}/submit`, { method: "POST" })
        : await fetch(`/api/v1/listings/${id}/archive`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: kind }),
          });
    const json = await res.json();
    setMsg(res.ok ? "Listing status updated." : json.error?.message || "Failed");
    loadAll();
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConvId || !replyText.trim()) return;
    const res = await fetch("/api/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: activeConvId, body: replyText }),
    });
    if (res.ok) {
      setReplyText("");
      loadAll();
    }
  }

  async function updateVisit(appointmentId: string, status: string) {
    await fetch("/api/v1/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId, status }),
    });
    loadAll();
  }

  async function respondOffer(offerId: string, action: string) {
    await fetch("/api/v1/offers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerId, action }),
    });
    loadAll();
  }

  async function submitVerification(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetLevel: verLevel,
        listingId: verListingId || undefined,
        docType: verDocType,
        storageKey: `pending-review/${Date.now()}-${verDocType.toLowerCase()}.pdf`,
        mimeType: "application/pdf",
        notes: verSummary || `${verDocType} submitted from user dashboard`,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setVerSummary("");
      setMsg("Verification request queued for independent Verifier officer review.");
      loadAll();
    } else {
      setMsg(json.error?.message || "Verification submission failed.");
    }
  }

  async function appealVerification(requestId: string) {
    const res = await fetch("/api/v1/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "APPEAL",
        requestId,
        appealReason: "Updated supporting ownership documentation provided for re-review.",
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? "Appeal submitted for second-level review." : json.error?.message || "Appeal failed.");
    loadAll();
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: fullNameInput,
        phone: phoneInput,
        whatsappNumber: whatsappInput,
        city: cityInput,
        bio: bioInput,
        showPhonePublic,
        showEmailPublic,
        areaUnit: areaUnitPref,
        marlaSqFt: marlaPref,
        emailAlertsOptIn,
        smsAlertsOptIn,
        whatsappOptIn,
      }),
    });
    const json = await res.json();
    setMsg(res.ok ? "Profile, privacy & regional preferences saved." : json.error?.message || "Update failed.");
    if (res.ok) loadAll();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: curPassword, newPassword }),
    });
    const json = await res.json();
    if (res.ok) {
      setCurPassword("");
      setNewPassword("");
      setMsg("Password changed successfully. Other sessions revoked.");
    } else {
      setMsg(json.error?.message || "Failed to update password.");
    }
  }

  async function initMfa() {
    const res = await fetch("/api/v1/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "INIT_SETUP" }),
    });
    const json = await res.json();
    if (json.success) {
      setMfaSecret(json.data.secret);
      setMfaQr(json.data.qrDataUrl ?? null);
    }
  }

  async function confirmMfa() {
    const res = await fetch("/api/v1/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CONFIRM_ENABLE", code: mfaCode }),
    });
    if (res.ok) {
      setMsg("MFA enabled!");
      setMfaSecret(null);
      setMfaQr(null);
      setMfaCode("");
      loadAll();
    } else {
      setMsg("Invalid TOTP code.");
    }
  }

  async function terminateSession(sessionId: string) {
    await fetch(`/api/v1/auth/sessions?sessionId=${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    loadAll();
  }

  async function handleExportData() {
    const res = await fetch("/api/v1/users/me/export", { method: "POST" });
    const json = await res.json();
    if (json.success) setExportJson(JSON.stringify(json.data.payload, null, 2));
  }

  async function handleDeleteAccount() {
    const res = await fetch("/api/v1/users/me/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "User dashboard deletion request" }),
    });
    const json = await res.json();
    setMsg(
      json.data?.status === "BLOCKED_LEGAL_HOLD"
        ? json.data.message
        : "Account deletion processed.",
    );
  }

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-slate-500">Loading dashboard...</div>;
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <Card>
          <CardContent className="py-10 space-y-4">
            <p className="font-semibold text-slate-900">Sign in to access your ZAMEENZONE Dashboard</p>
            <Link
              href={`/${locale}/login`}
              className="inline-block rounded-lg bg-[#0B4F3E] px-5 py-2 text-sm font-semibold text-white"
            >
              Sign In
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Welcome, {profile.fullName}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="emerald">Verification Level {profile.verificationLevel}</Badge>
            {profile.roles.map((r, i) => (
              <Badge key={i} variant="blue">{r.role}{r.organizationName ? ` (${r.organizationName})` : ""}</Badge>
            ))}
            {profile.cnicMasked && <Badge variant="slate">CNIC: {profile.cnicMasked}</Badge>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/${locale}/listings/new`}
            className="rounded-lg bg-[#0B4F3E] px-3 py-1.5 text-xs font-semibold text-white"
          >
            + Post Property
          </Link>
          <Link
            href={`/${locale}/portal`}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Role Portals
          </Link>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </div>

      {msg && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">{msg}</div>}

      <div className="mb-6 flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
        {(
          [
            "OVERVIEW",
            "MY_LISTINGS",
            "MESSAGES",
            "VISITS",
            "OFFERS",
            "VERIFICATION",
            "PROFILE",
            "SECURITY",
            "PRIVACY",
          ] as Tab[]
        ).map((t) => (
          <Button key={t} size="sm" variant={tab === t ? "primary" : "ghost"} onClick={() => setTab(t)}>
            {t.replace("_", " ")}
          </Button>
        ))}
      </div>

      {tab === "OVERVIEW" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Notifications ({notifications.filter((n) => !n.readAt).length} unread)</CardTitle>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await fetch("/api/v1/notifications", { method: "PATCH", body: "{}" });
                  loadAll();
                }}
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" /> Mark all read
              </Button>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {notifications.length === 0 ? (
                <p className="text-slate-500">No notifications yet.</p>
              ) : (
                notifications.slice(0, 8).map((n) => (
                  <div key={n.id} className={`rounded-lg border p-2.5 ${n.readAt ? "bg-white border-slate-100" : "bg-emerald-50/60 border-emerald-200"}`}>
                    <p className="font-semibold text-slate-900">{n.title}</p>
                    <p className="text-slate-600">{n.body}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Saved Favorites ({favorites.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {favorites.length === 0 ? (
                  <p className="text-slate-500">No favorites saved yet.</p>
                ) : (
                  favorites.map((f) => (
                    <div key={f.id} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <Link href={`/${locale}/listings/${f.id}`} className="font-semibold text-[#0B4F3E] hover:underline">
                        {f.title}
                      </Link>
                      <span>{f.priceFormatted}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Saved Searches ({savedSearches.length})</CardTitle></CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {savedSearches.length === 0 ? (
                  <p className="text-slate-500">Save any search filter from Buy or Rent.</p>
                ) : (
                  savedSearches.map((s) => (
                    <div key={s.id} className="rounded bg-slate-50 p-2 font-medium text-slate-800">{s.name}</div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "MY_LISTINGS" && (
        <Card>
          <CardHeader><CardTitle>My Listings ({myListings.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {myListings.length === 0 ? (
              <p className="text-slate-500">No listings created yet. Click + Post Property to get started.</p>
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
                      className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-2.5 font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Edit
                    </Link>
                    {l.status === "DRAFT" && (
                      <Button size="sm" onClick={() => listingAction(l.id, "SUBMIT")}>Submit</Button>
                    )}
                    {l.status === "PUBLISHED" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => listingAction(l.id, "SOLD_RENTED")}>Mark Sold</Button>
                        <Button size="sm" variant="ghost" onClick={() => listingAction(l.id, "WITHDRAWN")}>Withdraw</Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "MESSAGES" && (
        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle>Conversations</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-500">No conversations yet. Send an enquiry on any listing.</p>
              ) : (
                conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveConvId(c.id)}
                    className={`w-full rounded-lg border p-2.5 text-left text-xs cursor-pointer ${
                      activeConvId === c.id ? "border-[#0B4F3E] bg-emerald-50" : "border-slate-200"
                    }`}
                  >
                    <p className="font-semibold text-slate-900">{c.subject}</p>
                    <p className="text-slate-500">{c.userA.fullName} &harr; {c.userB.fullName}</p>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardHeader><CardTitle>Thread</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {conversations
                  .find((c) => c.id === activeConvId)
                  ?.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg px-3 py-2 text-xs ${
                        m.senderId === profile.id ? "ml-10 bg-[#0B4F3E] text-white" : "mr-10 bg-slate-100 text-slate-800"
                      }`}
                    >
                      <p>{m.body}</p>
                    </div>
                  ))}
              </div>
              {activeConvId && (
                <form onSubmit={sendReply} className="flex gap-2">
                  <Input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Type a secure message..." />
                  <Button type="submit">Send</Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "VISITS" && (
        <Card>
          <CardHeader><CardTitle>Scheduled Visits ({appointments.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {appointments.length === 0 ? (
              <p className="text-slate-500 text-xs">No visits scheduled.</p>
            ) : (
              appointments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-slate-900">{a.listing.title}</p>
                    <p className="text-xs text-slate-600">{a.mode} &bull; {new Date(a.scheduledFor).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="emerald">{a.status}</Badge>
                    {a.hostId === profile.id && a.status === "REQUESTED" && (
                      <>
                        <Button size="sm" onClick={() => updateVisit(a.id, "CONFIRMED")}>Confirm</Button>
                        <Button size="sm" variant="danger" onClick={() => updateVisit(a.id, "REJECTED")}>Reject</Button>
                      </>
                    )}
                    {a.status !== "CANCELLED" && (
                      <Button size="sm" variant="outline" onClick={() => updateVisit(a.id, "CANCELLED")}>Cancel</Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "OFFERS" && (
        <Card>
          <CardHeader><CardTitle>Non-Binding Offers ({offers.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {offers.length === 0 ? (
              <p className="text-slate-500 text-xs">No offers submitted or received.</p>
            ) : (
              offers.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-slate-900">{o.listing.title}</p>
                    <p className="text-xs text-slate-600">PKR {o.amountRupees.toLocaleString()} &bull; Non-binding</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="gold">{o.status}</Badge>
                    {o.buyerId === profile.id && o.status === "SUBMITTED" && (
                      <Button size="sm" variant="outline" onClick={() => respondOffer(o.id, "WITHDRAWN")}>Withdraw</Button>
                    )}
                    {o.buyerId !== profile.id && o.status === "SUBMITTED" && (
                      <>
                        <Button size="sm" onClick={() => respondOffer(o.id, "ACCEPTED")}>Accept</Button>
                        <Button size="sm" variant="danger" onClick={() => respondOffer(o.id, "DECLINED")}>Decline</Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "VERIFICATION" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Request KYC / Property Verification</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={submitVerification} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Target Verification Badge</label>
                  <Select value={verLevel} onChange={(e) => setVerLevel(e.target.value)}>
                    <option value="IDENTITY_VERIFIED">CNIC / Identity Verified</option>
                    <option value="DOCUMENT_REVIEWED">Ownership Document Reviewed</option>
                    <option value="PHYSICALLY_INSPECTED">On-Site Physical Inspection</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Listing (Optional)</label>
                  <Select value={verListingId} onChange={(e) => setVerListingId(e.target.value)}>
                    <option value="">Account Identity Verification Only</option>
                    {myListings.map((l) => (
                      <option key={l.id} value={l.id}>{l.listingId} — {l.title}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Document Type</label>
                  <Select value={verDocType} onChange={(e) => setVerDocType(e.target.value)}>
                    <option value="CNIC">CNIC Front/Back</option>
                    <option value="FARD">Fard</option>
                    <option value="REGISTRY">Registry</option>
                    <option value="ALLOTMENT">Allotment Letter</option>
                    <option value="NOC">Society / Authority NOC</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Document Reference / Notes</label>
                  <Textarea value={verSummary} onChange={(e) => setVerSummary(e.target.value)} placeholder="Registry reference number or supporting notes..." />
                </div>
                <Button type="submit" className="w-full">Submit Verification Request</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>My Verification Requests ({verCases.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {verCases.length === 0 ? (
                <p className="text-slate-500">No verification requests submitted yet.</p>
              ) : (
                verCases.map((vc) => (
                  <div key={vc.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2.5">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {vc.targetLevel} {vc.listing ? `• ${vc.listing.listingCode}` : ""}
                      </p>
                      {vc.notes && <p className="text-slate-600">Note: {vc.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={vc.status === "APPROVED_BADGE" ? "emerald" : "gold"}>{vc.status}</Badge>
                      {vc.status === "REJECTED" && (
                        <Button size="sm" variant="outline" onClick={() => appealVerification(vc.id)}>
                          Appeal
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "PROFILE" && (
        <Card className="max-w-2xl">
          <CardHeader><CardTitle>Profile, Privacy &amp; Regional Preferences</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Full Name</label>
                  <Input value={fullNameInput} onChange={(e) => setFullNameInput(e.target.value)} required />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Phone Number</label>
                  <Input value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} placeholder="+92 300 0000000" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">WhatsApp Number</label>
                  <Input value={whatsappInput} onChange={(e) => setWhatsappInput(e.target.value)} placeholder="+92 300 0000000" />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">City</label>
                  <Input value={cityInput} onChange={(e) => setCityInput(e.target.value)} placeholder="e.g. Sahiwal" />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Bio / Agency Overview</label>
                <Textarea value={bioInput} onChange={(e) => setBioInput(e.target.value)} placeholder="Brief introduction..." />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Preferred Area Unit</label>
                  <Select value={areaUnitPref} onChange={(e) => setAreaUnitPref(e.target.value)}>
                    <option value="MARLA">Marla</option>
                    <option value="KANAL">Kanal</option>
                    <option value="SQFT">Sq Ft</option>
                    <option value="SQYD">Sq Yd</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Marla Standard</label>
                  <Select value={marlaPref} onChange={(e) => setMarlaPref(Number(e.target.value))}>
                    <option value={225}>225 sq ft / Marla (Standard)</option>
                    <option value={250}>250 sq ft / Marla</option>
                    <option value={272.25}>272.25 sq ft / Marla</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-700">Privacy &amp; Notification Alerts</p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={showPhonePublic} onChange={(e) => setShowPhonePublic(e.target.checked)} />
                  Display my phone number publicly on listings
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={showEmailPublic} onChange={(e) => setShowEmailPublic(e.target.checked)} />
                  Display my email address publicly on profile
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={emailAlertsOptIn} onChange={(e) => setEmailAlertsOptIn(e.target.checked)} />
                  Email alerts for saved searches &amp; enquiries
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={smsAlertsOptIn} onChange={(e) => setSmsAlertsOptIn(e.target.checked)} />
                  SMS alerts for urgent updates
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} />
                  WhatsApp notifications opt-in
                </label>
              </div>
              <Button type="submit">Save Profile &amp; Preferences</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "SECURITY" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Change Password</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium text-slate-600">Current Password</label>
                  <Input type="password" value={curPassword} onChange={(e) => setCurPassword(e.target.value)} required />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-600">New Password (min 8 chars)</label>
                  <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
                </div>
                <Button type="submit" size="sm">Update Password</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>TOTP Multi-Factor Authentication</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p>Status: <strong>{profile.mfaEnabled ? "Enabled" : "Disabled"}</strong></p>
              {!profile.mfaEnabled && !mfaSecret && (
                <Button size="sm" onClick={initMfa}>
                  <Shield className="h-4 w-4" aria-hidden="true" /> Enable TOTP MFA
                </Button>
              )}
              {mfaSecret && (
                <div className="space-y-2 rounded bg-slate-50 p-3">
                  {mfaQr && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mfaQr} alt="Scan TOTP QR Code" className="h-36 w-36 rounded border border-slate-200 bg-white p-1" />
                  )}
                  <p>Manual Secret: <code className="font-bold">{mfaSecret}</code></p>
                  <div className="flex gap-2">
                    <Input value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} placeholder="6-digit code" />
                    <Button size="sm" onClick={confirmMfa}>Verify</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="md:col-span-2">
            <CardHeader><CardTitle>Active Sessions &amp; Login History</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {sessionsData?.sessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                  <div>
                    <p className="font-medium">{s.ipAddress} {s.id === sessionsData.currentSessionId ? "(Current)" : ""}</p>
                    <p className="text-slate-500 truncate max-w-md">{s.deviceLabel}</p>
                  </div>
                  {s.id !== sessionsData.currentSessionId && (
                    <Button size="sm" variant="danger" onClick={() => terminateSession(s.id)}>Terminate</Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "PRIVACY" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Export Personal Data (PRV-005)</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-slate-600">Download a portable JSON archive of your profile, consents, listings, and saved searches.</p>
              <Button size="sm" onClick={handleExportData}>
                <Download className="h-4 w-4" aria-hidden="true" /> Generate Data Export
              </Button>
              {exportJson && <pre className="max-h-56 overflow-auto rounded bg-slate-900 p-3 text-[11px] text-emerald-300">{exportJson}</pre>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Account Deletion (Honors Legal Holds, TC-020)</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-slate-600">Request anonymization/deletion of personal data. Accounts under active legal hold are retained lawfully.</p>
              <Button size="sm" variant="danger" onClick={handleDeleteAccount}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Request Account Deletion
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
