"use client";

import { useEffect, useState } from "react";

type Status = { configured: boolean; mode: "test" | "live"; updatedAt: string | null };
const field = "mt-2 w-full rounded-lg border border-white/10 bg-[#10151c] px-4 py-3 text-sm text-white outline-none focus:border-[#25b99b]";

export default function StripeSettingsPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [secretKey, setSecretKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/stripe-settings", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load payment settings.");
      setStatus(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load payment settings."); }
  }
  // Initial status load synchronizes this panel with the protected settings API.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/stripe-settings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secretKey, webhookSecret }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to connect Stripe.");
      setSecretKey(""); setWebhookSecret("");
      setStatus({ configured: true, mode: data.mode, updatedAt: new Date().toISOString() });
      setMessage("Stripe connected. Your secret keys are encrypted and never shown again.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to connect Stripe."); }
    finally { setBusy(false); }
  }

  return <div className="space-y-6 p-5 sm:p-8">
    <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Owner settings</p><h2 className="mt-2 text-2xl font-semibold">Payment setup</h2><p className="mt-1 text-xs text-slate-400">Connect your Stripe account to create customer checkout links and sync payments.</p></div>
    <section className="max-w-3xl rounded-xl border border-white/[0.06] bg-[#191f28] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Stripe account</h3><p className="mt-1 text-[10px] text-slate-500">Use API keys from your own Stripe account.</p></div>
        {status && <span className={status.configured ? "rounded-full bg-[#25b99b]/10 px-3 py-1 text-[10px] text-[#7ce2c9]" : "rounded-full bg-amber-400/10 px-3 py-1 text-[10px] text-amber-200"}>{status.configured ? "Connected · " + status.mode.toUpperCase() + " mode" : "Not connected"}</span>}
      </div>
      {error && <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">{error}</p>}
      {message && <p className="mt-4 rounded-lg border border-[#25b99b]/20 bg-[#25b99b]/10 p-3 text-xs text-[#7ce2c9]">{message}</p>}
      <form onSubmit={save} className="mt-5 space-y-4">
        <label className="block text-xs text-slate-300">Stripe Secret API key<input className={field} type="password" autoComplete="off" spellCheck={false} value={secretKey} onChange={e=>setSecretKey(e.target.value)} placeholder={status?.configured ? "Enter a new key to replace the saved key" : "sk_test_… or sk_live_…"} required /></label>
        <label className="block text-xs text-slate-300">Webhook signing secret<input className={field} type="password" autoComplete="off" spellCheck={false} value={webhookSecret} onChange={e=>setWebhookSecret(e.target.value)} placeholder={status?.configured ? "Enter a new signing secret to replace the saved one" : "whsec_…"} required /></label>
        <button disabled={busy} className="rounded-lg bg-[#25b99b] px-5 py-3 text-xs font-semibold text-[#07130f] disabled:opacity-50">{busy ? "Verifying and saving…" : status?.configured ? "Replace Stripe keys" : "Connect Stripe"}</button>
      </form>
      <div className="mt-6 border-t border-white/[0.06] pt-5">
        <h4 className="text-xs font-semibold">Webhook setup</h4>
        <p className="mt-2 text-xs leading-6 text-slate-400">In Stripe Dashboard, add this endpoint under Developers → Webhooks:</p>
        <code className="mt-2 block break-all rounded-lg bg-[#10151c] p-3 text-xs text-[#7ce2c9]">https://localweb-hq.vercel.app/api/stripe/webhook</code>
        <p className="mt-3 text-[10px] leading-5 text-slate-500">Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, charge.refunded, invoice.paid, invoice.payment_failed, customer.subscription.created, customer.subscription.updated, and customer.subscription.deleted.</p>
        <p className="mt-3 text-[10px] leading-5 text-slate-500">Keys are encrypted before being stored. The full key values are never returned to the browser. Use test-mode keys first, then switch to live mode when you are ready to accept real payments.</p>
      </div>
    </section>
  </div>;
}
