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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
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
        throw new Error(json.error?.message || "Sign in failed");
      }
      router.push(`/${locale}/dashboard`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Sign In to ZAMEENZONE</CardTitle>
          <p className="text-xs text-slate-600">Sign in with email or phone. Staff accounts require TOTP MFA.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="login-id" className="mb-1 block text-xs font-medium text-slate-600">
                Email or Phone
              </label>
              <Input
                id="login-id"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="customer@zameenzone.pk"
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
                TOTP MFA Code {needsMfa ? "(Required)" : "(Staff / MFA accounts only)"}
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

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Demo Seeded Accounts (Password: Zameen@2026!)</p>
            <p>Customer: <code>customer@zameenzone.pk</code></p>
            <p>Agent (Org 1): <code>agent1@zameenzone.pk</code></p>
            <p>Developer: <code>developer@zameenzone.pk</code></p>
            <p>Admin / Verifier / Finance (MFA Secret: <code>JBSWY3DPEHPK3PXP</code>): <code>admin@zameenzone.pk</code>, <code>verifier@zameenzone.pk</code>, <code>finance@zameenzone.pk</code></p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
