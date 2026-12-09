"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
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
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setUnverifiedEmail(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, totpCode: totpCode || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.error?.code === "MFA_REQUIRED") {
          setNeedsMfa(true);
        }
        if (json.error?.code === "EMAIL_NOT_VERIFIED") {
          setUnverifiedEmail(json.error?.details?.email || identifier);
        }
        throw new Error(json.error?.message || "Sign in failed");
      }

      if (json.data?.mfaEnrollmentRequired) {
        const initRes = await fetch("/api/v1/auth/mfa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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

      router.push(`/${locale}/dashboard`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleEnrollConfirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CONFIRM_ENABLE", code: enrollCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Invalid TOTP code");
      router.push(`/${locale}/dashboard`);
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
            {enrollStep ? "Complete Mandatory MFA Enrollment" : "Sign In to ZAMEENZONE"}
          </CardTitle>
          <p className="text-xs text-slate-600">
            {enrollStep
              ? "Scan the QR code in your authenticator app and enter the 6-digit verification code."
              : "Sign in with your email or mobile number. Staff accounts require TOTP MFA."}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 space-y-1">
              <p>{error}</p>
              {unverifiedEmail && (
                <Link
                  href={`/${locale}/verify-otp?target=${encodeURIComponent(unverifiedEmail)}`}
                  className="inline-block font-semibold text-[#0B4F3E] underline"
                >
                  Verify your email OTP now
                </Link>
              )}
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
                {busy ? "Verifying..." : "Verify & Complete Sign In"}
              </Button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label htmlFor="login-id" className="mb-1 block text-xs font-medium text-slate-600">
                    Email or Phone
                  </label>
                  <Input
                    id="login-id"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="login-pw" className="mb-1 block text-xs font-medium text-slate-600">
                    Password
                  </label>
                  <Input
                    id="login-pw"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="login-totp" className="mb-1 block text-xs font-medium text-slate-600">
                    TOTP MFA Code {needsMfa ? "(Required)" : "(If MFA enabled)"}
                  </label>
                  <Input
                    id="login-totp"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit authenticator code"
                  />
                </div>
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <div className="flex justify-between text-xs text-slate-600">
                <Link href={`/${locale}/register`} className="font-semibold text-[#0B4F3E] hover:underline">
                  Create Account
                </Link>
                <Link href={`/${locale}/reset-password`} className="hover:underline">
                  Forgot Password?
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
