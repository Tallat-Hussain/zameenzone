"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function SetPasswordInner({ surface }: { surface: "public" | "admin" }) {
  const locale = useLocale();
  const router = useRouter();
  const sp = useSearchParams();
  const token = sp.get("token") ?? "";
  const apiBase = surface === "admin" ? "/api/admin/v1" : "/api/v1";
  const csrfHeaders: Record<string, string> =
    surface === "admin" ? { "Content-Type": "application/json", "X-Admin-CSRF": "1" } : { "Content-Type": "application/json" };

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState<"PASSWORD" | "MFA" | "DONE">("PASSWORD");
  const [email, setEmail] = useState("");
  const [mfaSecret, setMfaSecret] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError("Setup token is missing from the link.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/auth/set-password`, {
        method: "POST",
        headers: csrfHeaders,
        body: JSON.stringify({ token, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.details?.[0]?.message || json.error?.message || "Failed to set password");

      setEmail(json.data.email);
      if (json.data.mustEnrollMfa && surface === "admin") {
        const loginRes = await fetch(`${apiBase}/auth/login`, {
          method: "POST",
          headers: csrfHeaders,
          body: JSON.stringify({ identifier: json.data.email, password: newPassword }),
        });
        if (loginRes.ok) {
          const mfaRes = await fetch(`${apiBase}/auth/mfa`, {
            method: "POST",
            headers: csrfHeaders,
            body: JSON.stringify({ action: "INIT_SETUP" }),
          });
          const mfaJson = await mfaRes.json();
          if (mfaRes.ok) {
            setMfaSecret(mfaJson.data.secret);
            setQrDataUrl(mfaJson.data.qrDataUrl ?? null);
            setStep("MFA");
            return;
          }
        }
      }
      setStep("DONE");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set password");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmMfa(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/auth/mfa`, {
        method: "POST",
        headers: csrfHeaders,
        body: JSON.stringify({ action: "CONFIRM_ENABLE", code: totpCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Invalid TOTP code");
      setStep("DONE");
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>
          {step === "PASSWORD"
            ? "Set Your Account Password"
            : step === "MFA"
              ? "Mandatory TOTP MFA Enrollment"
              : "Account Setup Complete"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        {step === "PASSWORD" && (
          <form onSubmit={handleSetPassword} className="space-y-3">
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars, 1 upper, 1 digit)"
              required
            />
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              required
            />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Saving..." : "Save Password & Continue"}
            </Button>
          </form>
        )}

        {step === "MFA" && (
          <form onSubmit={handleConfirmMfa} className="space-y-3">
            <p className="text-xs text-slate-600">
              Scan this QR code in your authenticator app for <strong>{email}</strong>, then enter the 6-digit code.
            </p>
            {qrDataUrl && (
              <div className="flex justify-center rounded-lg border border-slate-200 bg-white p-3">
                <img src={qrDataUrl} alt="TOTP QR Code" className="h-44 w-44" />
              </div>
            )}
            <p className="rounded bg-slate-50 p-2 text-center font-mono text-xs text-slate-800">
              Secret: {mfaSecret}
            </p>
            <Input
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="6-digit authenticator code"
              required
            />
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Verifying..." : "Enable MFA & Finish"}
            </Button>
          </form>
        )}

        {step === "DONE" && (
          <div className="space-y-3 text-center">
            <p className="text-emerald-800 font-medium">Your account is configured and ready.</p>
            <Button
              type="button"
              className="w-full"
              onClick={() => router.push(surface === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`)}
            >
              Continue
            </Button>
            <Link
              href={surface === "admin" ? `/${locale}/admin/login` : `/${locale}/login`}
              className="block text-xs text-[#0B4F3E] hover:underline"
            >
              Return to Sign In
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SetPasswordClient({ surface }: { surface: "public" | "admin" }) {
  return (
    <div className="px-4 py-12">
      <Suspense fallback={null}>
        <SetPasswordInner surface={surface} />
      </Suspense>
    </div>
  );
}
