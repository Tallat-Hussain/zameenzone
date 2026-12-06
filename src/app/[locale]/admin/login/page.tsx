"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AdminLoginPage() {
  const locale = useLocale();
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [enrollStep, setEnrollStep] = useState(false);
  const [mfaSecret, setMfaSecret] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [enrollCode, setEnrollCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-CSRF": "1" },
        body: JSON.stringify({ identifier, password, totpCode: totpCode || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.error?.code === "MFA_REQUIRED") setNeedsMfa(true);
        throw new Error(json.error?.message || "Admin sign in failed");
      }

      if (json.data?.mfaEnrollmentRequired) {
        const initRes = await fetch("/api/admin/v1/auth/mfa", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Admin-CSRF": "1" },
          body: JSON.stringify({ action: "INIT_SETUP" }),
        });
        const initJson = await initRes.json();
        if (initRes.ok) {
          setMfaSecret(initJson.data.secret);
          setQrDataUrl(initJson.data.qrDataUrl ?? null);
          setEnrollStep(true);
          return;
        }
      }

      router.push(`/${locale}/admin`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleEnrollConfirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/v1/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-CSRF": "1" },
        body: JSON.stringify({ action: "CONFIRM_ENABLE", code: enrollCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Invalid TOTP code");
      router.push(`/${locale}/admin`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA enrollment failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            {enrollStep ? "Mandatory Staff MFA Enrollment" : "Admin & Staff Operations Sign In"}
          </CardTitle>
          <p className="text-xs text-slate-600">
            {enrollStep
              ? "Scan the QR code in your authenticator app and enter the 6-digit code to activate your session."
              : "Restricted to authorized ZAMEENZONE staff accounts with TOTP MFA."}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          {enrollStep ? (
            <form onSubmit={handleEnrollConfirm} className="space-y-3">
              {qrDataUrl && (
                <div className="flex justify-center rounded-lg border border-slate-200 bg-white p-3">
                  <img src={qrDataUrl} alt="TOTP QR Code" className="h-44 w-44" />
                </div>
              )}
              <p className="rounded bg-slate-50 p-2 text-center font-mono text-xs text-slate-800">
                Secret: {mfaSecret}
              </p>
              <Input
                value={enrollCode}
                onChange={(e) => setEnrollCode(e.target.value)}
                placeholder="6-digit authenticator code"
                required
              />
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Verifying..." : "Enable MFA & Enter Console"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="adm-id" className="mb-1 block text-xs font-medium text-slate-600">
                  Staff Email
                </label>
                <Input
                  id="adm-id"
                  type="email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="staff@example.com"
                  required
                />
              </div>
              <div>
                <label htmlFor="adm-pw" className="mb-1 block text-xs font-medium text-slate-600">
                  Password
                </label>
                <Input
                  id="adm-pw"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="adm-totp" className="mb-1 block text-xs font-medium text-slate-600">
                  TOTP MFA Code {needsMfa ? "(Required)" : "(6-digit code)"}
                </label>
                <Input
                  id="adm-totp"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="6-digit authenticator code"
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Signing in..." : "Sign In to Admin Surface"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
