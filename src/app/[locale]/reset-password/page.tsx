"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ResetPasswordPage() {
  const locale = useLocale();
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"REQ" | "CONFIRM" | "DONE">("REQ");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function requestReset(e?: React.FormEvent) {
    e?.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = await res.json();
      if (!res.ok) {
        const retrySecs = Number(json.error?.details?.retryAfterSeconds ?? 0);
        if (retrySecs > 0) setCooldown(retrySecs);
        setStatusMsg({
          ok: false,
          text: json.error?.message || "Failed to send password reset code.",
        });
        return;
      }
      setCooldown(Number(json.data?.cooldownSeconds ?? 60));
      setStatusMsg({
        ok: true,
        text: json.data?.message || "If an account exists, a password reset code has been dispatched.",
      });
      setStep("CONFIRM");
    } catch {
      setStatusMsg({ ok: false, text: "Network error while requesting password reset." });
    } finally {
      setBusy(false);
    }
  }

  async function confirmReset(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, code, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusMsg({
          ok: false,
          text: json.error?.details?.[0]?.message || json.error?.message || "Password reset failed",
        });
        return;
      }
      setStatusMsg({ ok: true, text: "Password updated! You may now sign in with your new password." });
      setStep("DONE");
    } catch {
      setStatusMsg({ ok: false, text: "Network error while resetting password." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>Password Recovery</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {statusMsg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                statusMsg.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {statusMsg.text}
            </div>
          )}
          {step === "REQ" && (
            <form onSubmit={requestReset} className="space-y-3">
              <Input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="Account Email or Phone"
                required
              />
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Sending..." : "Send Reset OTP"}
              </Button>
            </form>
          )}
          {step === "CONFIRM" && (
            <form onSubmit={confirmReset} className="space-y-3">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="6-digit OTP from email"
                inputMode="numeric"
                maxLength={6}
                required
              />
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New Password (min 8 chars, 1 upper, 1 digit)"
                required
              />
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Resetting..." : "Reset Password"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || cooldown > 0}
                onClick={() => requestReset()}
                className="w-full"
              >
                {cooldown > 0 ? `Resend Code in ${cooldown}s` : "Resend Reset Code"}
              </Button>
            </form>
          )}
          {step === "DONE" && (
            <Link
              href={`/${locale}/login`}
              className="block rounded-lg bg-[#0B4F3E] px-4 py-2 text-center text-xs font-semibold text-white hover:bg-[#083B2E]"
            >
              Sign In
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
