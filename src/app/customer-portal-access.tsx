"use client";

import { useState } from "react";

type Result = { email: string; password?: string; action: string };

export default function CustomerPortalAccess({ customerId, email }: { customerId: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [password, setPassword] = useState("");

  async function run(action: "create" | "reset" | "disable" | "enable") {
    setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/customer-portal/invite", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, action, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Customer login action failed.");
      setResult(data);
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Customer login action failed.");
    } finally { setBusy(false); }
  }

  return <div className="mt-3 min-w-[210px] space-y-2">
    <p className="text-[10px] font-semibold text-slate-300">Customer portal login</p>
    <p className="text-[9px] text-slate-500">{email || "Add a contact email first."}</p>
    <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} minLength={password ? 10 : undefined} maxLength={72} placeholder="Set password (optional; 10+ characters)" className="w-full rounded-md border border-white/10 bg-[#10151c] px-3 py-2 text-[10px] text-white placeholder:text-slate-600" />
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy || !email} onClick={() => void run("create")}
        className="rounded-md border border-[#25b99b]/30 px-3 py-2 text-[10px] text-[#7ce2c9] disabled:opacity-40">
        {busy ? "Working…" : "Create login"}
      </button>
      <button type="button" disabled={busy || !email} onClick={() => void run("reset")}
        className="rounded-md border border-white/10 px-3 py-2 text-[10px] text-slate-300 disabled:opacity-40">
        Reset password
      </button>
    </div>
    {result?.password && <div className="rounded-lg border border-[#25b99b]/30 bg-[#25b99b]/10 p-3">
      <p className="text-[10px] font-semibold text-[#7ce2c9]">Login credentials — copy and give these to the customer</p>
      <p className="mt-2 break-all text-[10px] text-slate-200">Email: {result.email}</p>
      <p className="mt-1 break-all font-mono text-xs text-white">Password: {result.password}</p>
      <button type="button" onClick={() => void navigator.clipboard?.writeText("Email: " + result.email + "\nPassword: " + result.password)}
        className="mt-2 rounded bg-[#25b99b] px-3 py-2 text-[10px] font-semibold text-[#07130f]">Copy credentials</button>
      <p className="mt-2 text-[9px] text-slate-400">This password is shown only now. Save it or share it securely.</p>
    </div>}
    {result && !result.password && <p className="text-[10px] text-[#7ce2c9]">Customer login {result.action} successfully.</p>}
    {error && <p className="text-[10px] text-red-300">{error}</p>}
  </div>;
}
