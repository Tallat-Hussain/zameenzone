"use client";

import { Suspense, useState } from "react";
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
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    const res = await fetch("/api/v1/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, purpose, code }),
    });
    const json = await res.json();
    if (!res.ok) {
      setResult({ ok: false, text: json.error?.message || "Invalid OTP" });
      return;
    }
    setResult({ ok: true, text: "Verified! You may now sign in." });
  }

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Verify OTP Code</CardTitle>
        <p className="text-xs text-slate-600">
          Find your sandbox OTP in{" "}
          <Link href={`/${locale}/dev/outbox`} className="font-semibold text-[#0B4F3E] underline">
            /dev/outbox
          </Link>.
        </p>
      </CardHeader>
      <CardContent>
        {result && (
          <div
            className={`mb-3 rounded-lg border px-3 py-2 text-xs ${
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
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit OTP" required />
          <Button type="submit" className="w-full">Verify OTP</Button>
        </form>
        <div className="mt-4 text-center text-xs">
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
