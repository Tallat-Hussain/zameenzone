"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

function VerifyOtpInner() {
  const locale = useLocale();
  const sp = useSearchParams();
  const [target, setTarget] = useState(sp.get("target") ?? "");
  const [purpose, setPurpose] = useState("REGISTER_EMAIL");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, purpose, code }),
      });
      const json = await res.json();
      if (!res.ok) {
        setResult({
          ok: false,
          text: json.error?.details?.[0]?.message || json.error?.message || "Invalid OTP code",
        });
        return;
      }
      setResult({ ok: true, text: "Verified! You may now sign in." });
    } catch {
      setResult({ ok: false, text: "Network error while verifying code. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    if (!target.trim()) {
      setResult({ ok: false, text: "Enter your email address or phone number first." });
      return;
    }
    setResult(null);
    setResending(true);
    try {
      const res = await fetch("/api/v1/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, purpose }),
      });
      const json = await res.json();
      if (!res.ok) {
        const retrySecs = Number(json.error?.details?.retryAfterSeconds ?? 0);
        if (retrySecs > 0) setCooldown(retrySecs);
        setResult({
          ok: false,
          text: json.error?.message || "Could not resend verification code.",
        });
        return;
      }
      setCooldown(Number(json.data?.cooldownSeconds ?? 60));
      setResult({ ok: true, text: "A fresh 6-digit verification code has been sent." });
    } catch {
      setResult({ ok: false, text: "Network error while resending code. Please try again." });
    } finally {
      setResending(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Verify OTP Code</CardTitle>
        <p className="text-xs text-slate-600">
          Enter the 6-digit verification code sent to your registered email address (valid for 15 minutes).
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {result && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              result.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {result.text}
          </div>
        )}
        <form onSubmit={handleVerify} className="space-y-3">
          <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Email or Phone" required />
          <Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            <option value="REGISTER_EMAIL">Verify Email</option>
            <option value="REGISTER_PHONE">Verify Mobile OTP</option>
          </Select>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit OTP"
            inputMode="numeric"
            maxLength={6}
            required
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Verifying..." : "Verify OTP"}
          </Button>
        </form>

        <div className="flex items-center justify-between pt-1 text-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
          >
            {resending
              ? "Sending..."
              : cooldown > 0
                ? `Resend in ${cooldown}s`
                : "Resend OTP"}
          </Button>
          <Link href={`/${locale}/login`} className="font-semibold text-[#0B4F3E] hover:underline">
            Proceed to Sign In
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function VerifyOtpPage() {
  return (
    <div className="px-4 py-12">
      <Suspense fallback={null}>
        <VerifyOtpInner />
      </Suspense>
    </div>
  );
}
