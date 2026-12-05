"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export default function RegisterPage() {
  const locale = useLocale();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("CUSTOMER");
  const [organizationName, setOrganizationName] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone: phone || undefined,
          password,
          role,
          organizationName: role !== "CUSTOMER" ? organizationName : undefined,
          acceptedTerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.details?.[0]?.message || json.error?.message || "Registration failed");
      }
      router.push(`/${locale}/verify-otp?target=${encodeURIComponent(email)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Create ZAMEENZONE Account</CardTitle>
          <p className="text-xs text-slate-600">OTP verification codes are delivered to /dev/outbox in sandbox mode.</p>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-3">
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" required />
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" required />
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile (+923001234567)" />
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8 chars, 1 upper, 1 digit)" required />
            <Select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="CUSTOMER">Buyer / Seller / Tenant / Landlord</option>
              <option value="AGENCY_OWNER">Real Estate Agency Owner</option>
              <option value="AGENT">Property Agent</option>
              <option value="DEVELOPER">Developer Representative</option>
              <option value="SOCIETY_REP">Housing Society Representative</option>
            </Select>
            {role !== "CUSTOMER" && (
              <Input
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Organization / Agency Name"
                required
              />
            )}
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
              I accept the draft Terms &amp; Privacy Notice
            </label>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Creating account..." : "Register & Send OTP"}
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-slate-600">
            Already registered?{" "}
            <Link href={`/${locale}/login`} className="font-semibold text-[#0B4F3E] hover:underline">
              Sign In
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
