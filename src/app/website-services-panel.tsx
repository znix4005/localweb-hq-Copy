"use client";

import { useState } from "react";
import { createWebsiteService, updateWebsiteService, deleteWebsiteService } from "@/app/auth/website-service-actions";

type BusinessOption = { id: string; name: string; contact_name: string; email: string };
type Service = {
  id: string; customer_id: string; business_name: string; contact_name: string; email: string;
  domain: string; hosting_provider: string; domain_registrar: string; stage: string;
  payment_status: string; price: number | null; stripe_checkout_url: string; stripe_reference: string;
  maintenance_enabled: boolean; maintenance_due_date: string; domain_renewal_date: string;
  next_follow_up: string; notes: string; updated_at: string;
};

const stageLabels: Record<string,string> = {
  awaiting_customer:"Waiting on customer", setup:"Account setup", design:"Design", building:"Building",
  review:"Customer review", ready:"Ready to launch", live:"Live", paused:"Paused"
};
const paymentLabels: Record<string,string> = {
  not_sent:"Not sent", checkout_sent:"Checkout sent", paid:"Paid", refunded:"Refunded"
};
const stages = ["awaiting_customer","setup","design","building","review","ready","live","paused"];
const payments = ["not_sent","checkout_sent","paid","refunded"];
const field = "w-full rounded-lg border border-white/10 bg-[#10151c] px-3 py-2.5 text-xs text-slate-100 outline-none focus:border-[#25b99b]";
const label = "mb-1.5 block text-[10px] font-medium text-slate-400";

function CheckoutLinkForm({ serviceId, defaultAmount }: { serviceId: string; defaultAmount: number | null }) {
  const [amount, setAmount] = useState(defaultAmount == null ? "" : String(defaultAmount));
  const [paymentType, setPaymentType] = useState("website");
  const [recurring, setRecurring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  async function createLink() {
    setBusy(true); setError(""); setUrl("");
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId, paymentType, amount: Math.round(Number(amount) * 100), recurring }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to create checkout link.");
      setUrl(data.url || "");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create checkout link."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4 rounded-lg border border-[#25b99b]/15 bg-[#101820] p-3">
    <p className="text-[10px] font-semibold text-[#7ce2c9]">Create a Stripe payment link</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-4">
      <select value={paymentType} onChange={e=>setPaymentType(e.target.value)} className={field}>
        <option value="website">Website payment</option><option value="website_deposit">Website deposit</option><option value="website_balance">Final balance</option><option value="hosting">Hosting</option><option value="maintenance">Maintenance</option><option value="custom">Custom work</option>
      </select>
      <input aria-label="Payment amount in dollars" type="number" min="1" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Amount ($)" className={field}/>
      <label className="flex items-center gap-2 rounded-lg border border-white/10 px-3 text-[10px] text-slate-300"><input type="checkbox" checked={recurring} onChange={e=>setRecurring(e.target.checked)} className="accent-[#25b99b]"/> Monthly recurring</label>
      <button type="button" disabled={busy || !amount || Number(amount)<1} onClick={createLink} className="rounded-lg bg-[#25b99b] px-3 py-2 text-[10px] font-semibold text-[#07130f] disabled:opacity-50">{busy?"Creating...":"Create checkout"}</button>
    </div>
    {error && <p className="mt-2 text-[10px] text-red-300">{error}</p>}
    {url && <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px]"><a className="text-[#7ce2c9] underline" href={url} target="_blank" rel="noreferrer">Open payment checkout</a><button type="button" onClick={()=>navigator.clipboard.writeText(url)} className="text-slate-300 underline">Copy link</button></div>}
  </div>;
}

export default function WebsiteServicesPanel({ records, businesses, canManage }: {
  records: Service[]; businesses: BusinessOption[]; canManage: boolean;
}) {
  const active = records.filter(r => r.stage !== "live" && r.stage !== "paused").length;
  const live = records.filter(r => r.stage === "live").length;
  const unpaid = records.filter(r => r.payment_status === "not_sent" || r.payment_status === "checkout_sent").length;
  const due = records.filter(r => r.next_follow_up && r.next_follow_up <= new Date().toISOString().slice(0,10)).length;

  return <div className="space-y-6 p-5 sm:p-8">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Client work tracker</p>
        <h2 className="mt-2 text-2xl font-semibold">Website Services</h2>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">Track website orders, Stripe checkout, customer setup, and launch progress. Customers keep ownership of their hosting and domains.</p>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[[ "In progress",active ],[ "Live",live ],[ "Payment to check",unpaid ],[ "Follow-ups due",due ]].map(([title,value]) =>
        <div key={title} className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4">
          <p className="text-[10px] text-slate-500">{title}</p><p className="mt-2 text-2xl font-semibold">{value}</p>
        </div>)}
    </div>

    {canManage && <details className="rounded-xl border border-[#25b99b]/20 bg-[#191f28] p-5" open={records.length === 0}>
      <summary className="cursor-pointer list-none text-sm font-semibold text-[#7ce2c9]">+ Add website order</summary>
      <form action={createWebsiteService} className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <label><span className={label}>Business *</span><select name="customerId" required className={field} defaultValue=""><option value="" disabled>Select a business</option>{businesses.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label><span className={label}>Domain</span><input name="domain" placeholder="example.com" className={field}/></label>
        <label><span className={label}>Hosting provider</span><input name="hostingProvider" placeholder="Customer&apos;s hosting company" className={field}/></label>
        <label><span className={label}>Domain registrar</span><input name="domainRegistrar" placeholder="Where domain is registered" className={field}/></label>
        <label><span className={label}>Work status</span><select name="stage" className={field} defaultValue="awaiting_customer">{stages.map(s=><option key={s} value={s}>{stageLabels[s]}</option>)}</select></label>
        <label><span className={label}>Stripe payment status</span><select name="paymentStatus" className={field} defaultValue="not_sent">{payments.map(s=><option key={s} value={s}>{paymentLabels[s]}</option>)}</select></label>
        <label><span className={label}>Order amount ($)</span><input name="price" type="number" min="0" max="1000000" step="0.01" placeholder="e.g. 499.00" className={field}/></label>
        <label><span className={label}>Stripe checkout link</span><input name="stripeCheckoutUrl" type="url" placeholder="https://buy.stripe.com/..." className={field}/></label>
        <label><span className={label}>Stripe payment / session reference</span><input name="stripeReference" placeholder="Optional ID from Stripe" className={field}/></label>
        <label><span className={label}>Next customer follow-up</span><input name="nextFollowUp" type="date" className={field}/></label>
        <label><span className={label}>Domain renewal date</span><input name="domainRenewalDate" type="date" className={field}/></label>
        <label><span className={label}>Maintenance due date</span><input name="maintenanceDue" type="date" className={field}/></label>
        <label className="flex items-center gap-2 self-end pb-2 text-xs text-slate-300"><input name="maintenanceEnabled" type="checkbox" className="accent-[#25b99b]"/> Customer has maintenance plan</label>
        <label className="sm:col-span-2 xl:col-span-3"><span className={label}>Notes / what you&apos;re waiting on</span><textarea name="notes" rows={3} maxLength={4000} placeholder="Waiting for logo, photos, hosting access, customer approval..." className={field}/></label>
        <div className="sm:col-span-2 xl:col-span-3"><button className="rounded-lg bg-[#25b99b] px-5 py-3 text-xs font-semibold text-[#07130f]">Save website order</button></div>
      </form>
    </details>}

    <div className="space-y-3">
      {records.length === 0 ? <div className="rounded-xl border border-white/[0.06] bg-[#191f28] p-10 text-center"><p className="text-sm font-medium">No website orders yet</p><p className="mt-2 text-xs text-slate-500">Add the first website order above to start tracking it.</p></div> :
      records.map(r=><article key={r.id} className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="text-sm font-semibold">{r.business_name}</h3><p className="mt-1 text-[10px] text-slate-500">{r.contact_name}{r.email ? " · "+r.email : ""}</p>
            <p className="mt-2 text-xs text-[#7ce2c9]">{r.domain || "Domain not set"}</p></div>
          <div className="flex flex-wrap gap-2"><span className="rounded-full bg-[#25b99b]/10 px-3 py-1.5 text-[10px] text-[#7ce2c9]">{stageLabels[r.stage] || r.stage}</span>
            <span className={`rounded-full px-3 py-1.5 text-[10px] ${r.payment_status === "paid" ? "bg-[#25b99b]/10 text-[#7ce2c9]" : "bg-amber-400/10 text-amber-200"}`}>{paymentLabels[r.payment_status] || r.payment_status}</span></div>
        </div>
        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2 xl:grid-cols-4">
          <div><p className="text-[9px] text-slate-500">Hosting</p><p className="mt-1">{r.hosting_provider || "Not recorded"}</p></div>
          <div><p className="text-[9px] text-slate-500">Domain registrar</p><p className="mt-1">{r.domain_registrar || "Not recorded"}</p></div>
          <div><p className="text-[9px] text-slate-500">Order amount</p><p className="mt-1">{r.price == null ? "Not entered" : "$"+Number(r.price).toFixed(2)}</p></div>
          <div><p className="text-[9px] text-slate-500">Next follow-up</p><p className="mt-1">{r.next_follow_up || "Not scheduled"}</p></div>
        </div>
        {r.notes && <p className="mt-4 whitespace-pre-wrap text-[11px] leading-5 text-slate-400">{r.notes}</p>}
        <div className="mt-4 flex flex-wrap gap-3 border-t border-white/[0.06] pt-3 text-[10px]">
          {r.stripe_checkout_url && <a className="text-[#7ce2c9] underline" href={r.stripe_checkout_url} target="_blank" rel="noreferrer">Open Stripe checkout</a>}
          {r.maintenance_enabled && <span className="text-slate-400">Maintenance plan{r.maintenance_due_date ? " · due "+r.maintenance_due_date : ""}</span>}
          {r.domain_renewal_date && <span className="text-slate-400">Domain renewal · {r.domain_renewal_date}</span>}
          {r.stripe_reference && <span className="text-slate-500">Stripe ref: {r.stripe_reference}</span>}
        </div>
        {canManage && <CheckoutLinkForm serviceId={r.id} defaultAmount={r.price}/>}
        {canManage && <details className="mt-4 border-t border-white/[0.06] pt-3">
          <summary className="cursor-pointer text-[10px] font-semibold text-slate-400 hover:text-white">Edit this record</summary>
          <form action={updateWebsiteService} className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <input type="hidden" name="recordId" value={r.id}/>
            <label><span className={label}>Domain</span><input name="domain" defaultValue={r.domain} className={field}/></label>
            <label><span className={label}>Hosting provider</span><input name="hostingProvider" defaultValue={r.hosting_provider} className={field}/></label>
            <label><span className={label}>Domain registrar</span><input name="domainRegistrar" defaultValue={r.domain_registrar} className={field}/></label>
            <label><span className={label}>Work status</span><select name="stage" defaultValue={r.stage} className={field}>{stages.map(s=><option key={s} value={s}>{stageLabels[s]}</option>)}</select></label>
            <label><span className={label}>Stripe payment status</span><select name="paymentStatus" defaultValue={r.payment_status} className={field}>{payments.map(s=><option key={s} value={s}>{paymentLabels[s]}</option>)}</select></label>
            <label><span className={label}>Order amount ($)</span><input name="price" type="number" min="0" step="0.01" defaultValue={r.price ?? ""} className={field}/></label>
            <label><span className={label}>Stripe checkout link</span><input name="stripeCheckoutUrl" type="url" defaultValue={r.stripe_checkout_url} className={field}/></label>
            <label><span className={label}>Stripe reference</span><input name="stripeReference" defaultValue={r.stripe_reference} className={field}/></label>
            <label><span className={label}>Next follow-up</span><input name="nextFollowUp" type="date" defaultValue={r.next_follow_up} className={field}/></label>
            <label><span className={label}>Domain renewal</span><input name="domainRenewalDate" type="date" defaultValue={r.domain_renewal_date} className={field}/></label>
            <label><span className={label}>Maintenance due</span><input name="maintenanceDue" type="date" defaultValue={r.maintenance_due_date} className={field}/></label>
            <label className="flex items-center gap-2 self-end pb-2 text-xs text-slate-300"><input name="maintenanceEnabled" type="checkbox" defaultChecked={r.maintenance_enabled} className="accent-[#25b99b]"/> Maintenance plan</label>
            <label className="sm:col-span-2 xl:col-span-3"><span className={label}>Notes</span><textarea name="notes" rows={3} defaultValue={r.notes} maxLength={4000} className={field}/></label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2 xl:col-span-3"><button className="rounded-lg bg-[#25b99b] px-4 py-2.5 text-[10px] font-semibold text-[#07130f]">Save changes</button></div>
          </form>
          <form action={deleteWebsiteService} className="mt-3"><input type="hidden" name="recordId" value={r.id}/><button className="text-[10px] text-red-400">Delete record</button></form>
        </details>}
      </article>)}
    </div>
    <p className="text-[10px] leading-5 text-slate-600">Once Stripe is configured, verified payment events sync into the Payments page automatically. Never enter card details or secret keys here. Customers remain responsible for their hosting and domain bills unless you manage those services.</p>
  </div>;
}
