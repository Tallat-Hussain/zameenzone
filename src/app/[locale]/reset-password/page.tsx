"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ResetPasswordPage() {
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"REQ" | "CONFIRM">("REQ");
  const [msg, setMsg] = useState<string | null>(null);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target }),
    });
    const json = await res.json();
    setMsg(json.data?.message || json.error?.message || "If an account exists, a reset code was sent.");
    if (res.ok) setStep("CONFIRM");
  }

  async function confirmReset(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, code, newPassword }),
    });
    const json = await res.json();
    setMsg(res.ok ? "Password updated! Please sign in." : json.error?.message || "Failed");
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader><CardTitle>Password Recovery</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {msg && <p className="rounded bg-slate-100 p-2 text-xs text-slate-800">{msg}</p>}
          {step === "REQ" ? (
            <form onSubmit={requestReset} className="space-y-3">
              <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Account Email or Phone" required />
              <Button type="submit" className="w-full">Send Reset OTP</Button>
            </form>
          ) : (
            <form onSubmit={confirmReset} className="space-y-3">
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit OTP from email" required />
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New Password" required />
              <Button type="submit" className="w-full">Reset Password</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
