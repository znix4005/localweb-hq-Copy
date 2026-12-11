"use client";

import { useState } from "react";

type Service = {
  id:string; domain:string|null; hosting_provider:string|null; domain_registrar:string|null;
  stage:string; price:number|null; maintenance_enabled:boolean; maintenance_due_date:string|null;
  domain_renewal_date:string|null; updated_at:string; amount_paid:number; amount_due:number|null;
};
type Payment = {
  id:string; website_service_id:string|null; payment_type:string; description:string;
  amount_total:number; amount_refunded:number; currency:string; status:string;
  created_at:string; paid_at:string|null;
};
type Subscription = {
  id:string; product_type:string; status:string; price_amount:number|null;
  currency:string; interval:string|null; current_period_end:string|null; cancel_at_period_end:boolean;
};
const fmt=(cents:number,currency="usd")=>new Intl.NumberFormat("en-US",{style:"currency",currency:currency.toUpperCase()}).format(cents/100);
const title=(v:string)=>v.replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
const stages:Record<string,string>={awaiting_customer:"Waiting on you",setup:"Account setup",design:"Design",building:"Website being built",review:"Ready for your review",ready:"Ready to launch",live:"Website live",paused:"On hold"};

export default function CustomerPortalDashboard({businessName,contactName,email,customerId,otherBusinessCount,services,payments,subscriptions,paymentState,welcome,previewMode=false,logoutAction}:{
  businessName:string;contactName:string;email:string;customerId:string;otherBusinessCount:number;services:Service[];payments:Payment[];
  subscriptions:Subscription[];paymentState:string;welcome:boolean;previewMode?:boolean;logoutAction:()=>Promise<void>;
}) {
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  async function pay(serviceId:string) {
    setBusy(serviceId);setError("");
    try {
      const response=await fetch("/api/portal/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({serviceId,customerId})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Could not start checkout.");
      if(data.url)window.location.assign(data.url);
      else throw new Error("Stripe did not return a checkout link.");
    } catch(e) {setError(e instanceof Error?e.message:"Could not start checkout.");setBusy("");}
  }
  const totalDue=services.reduce((sum,s)=>sum+Number(s.amount_due||0),0);
  return <main className="apple-portal min-h-screen text-slate-100">
    <header className="border-b border-white/[0.07] bg-[#111820]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5">
        <div><p className="text-sm font-bold tracking-wide">LOCALWEB<span className="text-[#25b99b]"> HQ</span></p><p className="mt-1 text-[9px] uppercase tracking-[0.18em] text-slate-500">Customer Portal</p></div>
        <form action={logoutAction}><button className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5">{previewMode?"Back to admin":"Sign out"}</button></form>
      </div>
    </header>
    <div className="mx-auto max-w-5xl space-y-7 px-5 py-8 sm:py-10">
      <section><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#25b99b]">Your account</p><h1 className="mt-2 text-2xl font-semibold sm:text-3xl">Welcome{contactName?" back, "+contactName:""}.</h1><p className="mt-2 text-sm text-slate-400">{businessName} · {email}</p>{otherBusinessCount>0&&<a href="/portal" className="mt-3 inline-flex rounded-lg border border-[#25b99b]/30 px-3 py-2 text-xs text-[#7ce2c9]">Switch business ({otherBusinessCount+1} available)</a>}</section>
      {welcome&&<div className="rounded-xl border border-[#25b99b]/30 bg-[#25b99b]/10 p-4 text-sm text-[#7ce2c9]">Your customer portal is ready. Welcome!</div>}
      {paymentState==="success"&&<div className="rounded-xl border border-[#25b99b]/30 bg-[#25b99b]/10 p-4 text-sm text-[#7ce2c9]">Thanks! Stripe is confirming your payment. Your account will update automatically when payment confirmation arrives.</div>}
      {paymentState==="cancelled"&&<div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">Checkout was cancelled. No payment was taken.</div>}
      {error&&<div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-300">{error}</div>}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#151d27] p-5"><p className="text-[10px] text-slate-500">Outstanding balance</p><p className="mt-2 text-2xl font-semibold">{fmt(totalDue)}</p></div>
        <div className="rounded-xl border border-white/[0.07] bg-[#151d27] p-5"><p className="text-[10px] text-slate-500">Website services</p><p className="mt-2 text-2xl font-semibold">{services.length}</p></div>
        <div className="rounded-xl border border-white/[0.07] bg-[#151d27] p-5"><p className="text-[10px] text-slate-500">Payments recorded</p><p className="mt-2 text-2xl font-semibold">{payments.filter(p=>p.status==="paid").length}</p></div>
      </section>
      <section className="space-y-3">
        <div><h2 className="text-lg font-semibold">Your websites & invoices</h2><p className="mt-1 text-xs text-slate-500">See project progress and securely pay any remaining balance.</p></div>
        {services.length===0?<div className="rounded-xl border border-white/[0.07] bg-[#151d27] p-8 text-center text-sm text-slate-400">No website services have been added to your account yet.</div>:services.map(s=><article key={s.id} className="rounded-xl border border-white/[0.07] bg-[#151d27] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{s.domain||"Website project"}</h3><p className="mt-1 text-xs text-slate-500">Updated {new Date(s.updated_at).toLocaleDateString()}</p></div><span className="rounded-full bg-[#25b99b]/10 px-3 py-1.5 text-[10px] text-[#7ce2c9]">{stages[s.stage]||title(s.stage)}</span></div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div><p className="text-[9px] uppercase text-slate-500">Project total</p><p className="mt-1 text-sm font-medium">{s.price==null?"Not yet quoted":fmt(Math.round(s.price*100))}</p></div>
            <div><p className="text-[9px] uppercase text-slate-500">Paid</p><p className="mt-1 text-sm font-medium">{fmt(s.amount_paid)}</p></div>
            <div><p className="text-[9px] uppercase text-slate-500">Remaining</p><p className="mt-1 text-sm font-semibold">{s.amount_due==null?"—":fmt(s.amount_due)}</p></div>
          </div>
          {(s.hosting_provider||s.domain_registrar||s.maintenance_enabled)&&<div className="mt-4 border-t border-white/[0.06] pt-4 text-[10px] text-slate-400">{s.hosting_provider&&<p>Hosting: {s.hosting_provider}</p>}{s.domain_registrar&&<p className="mt-1">Domain registrar: {s.domain_registrar}</p>}{s.maintenance_enabled&&<p className="mt-1">Maintenance plan active{s.maintenance_due_date?" · next review "+s.maintenance_due_date:""}</p>}</div>}
          {s.domain_renewal_date&&<p className="mt-3 text-[10px] text-slate-500">Domain renewal date: {s.domain_renewal_date}</p>}
          {s.amount_due!=null&&s.amount_due>0&&<div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4"><p className="text-xs text-slate-300">Balance due <strong className="ml-1 text-white">{fmt(s.amount_due)}</strong></p>{previewMode?<button disabled className="cursor-not-allowed rounded-lg border border-white/10 px-5 py-3 text-xs font-semibold text-slate-500">Checkout disabled in preview</button>:<button disabled={busy===s.id} onClick={()=>void pay(s.id)} className="rounded-lg bg-[#25b99b] px-5 py-3 text-xs font-semibold text-[#07130f] disabled:opacity-50">{busy===s.id?"Opening secure checkout…":"Pay balance securely"}</button>}</div>}
          {s.amount_due===0&&s.price!=null&&<p className="mt-5 border-t border-white/[0.06] pt-4 text-xs font-medium text-[#7ce2c9]">Paid in full</p>}
        </article>)}
      </section>
      {subscriptions.length>0&&<section className="space-y-3"><h2 className="text-lg font-semibold">Hosting & maintenance subscriptions</h2>{subscriptions.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#151d27] p-4"><div><p className="text-sm font-medium">{title(s.product_type)}</p><p className="mt-1 text-[10px] text-slate-500">Status: {title(s.status)}{s.current_period_end?" · Current period ends "+new Date(s.current_period_end).toLocaleDateString():""}</p></div><p className="text-sm">{s.price_amount==null?"—":fmt(s.price_amount,s.currency)+"/"+(s.interval||"period")}</p></div>)}</section>}
      <section className="space-y-3"><div><h2 className="text-lg font-semibold">Payment history</h2><p className="mt-1 text-xs text-slate-500">Payments securely processed by Stripe.</p></div>
        {payments.length===0?<div className="rounded-xl border border-white/[0.07] bg-[#151d27] p-6 text-xs text-slate-500">No payments recorded yet.</div>:<div className="overflow-x-auto rounded-xl border border-white/[0.07] bg-[#151d27]"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-[9px] uppercase text-slate-500"><tr><th className="p-4">Date</th><th className="p-4">Description</th><th className="p-4">Amount</th><th className="p-4">Status</th></tr></thead><tbody>{payments.map(p=><tr key={p.id} className="border-t border-white/[0.06]"><td className="p-4 text-slate-400">{new Date(p.paid_at||p.created_at).toLocaleDateString()}</td><td className="p-4">{p.description||title(p.payment_type)}</td><td className="p-4">{fmt(p.amount_total,p.currency)}{p.amount_refunded>0?<span className="block text-[10px] text-amber-300">Refunded {fmt(p.amount_refunded,p.currency)}</span>:null}</td><td className="p-4 capitalize">{title(p.status)}</td></tr>)}</tbody></table></div>}
      </section>
      <p className="pb-6 text-center text-[10px] leading-5 text-slate-600">Payments are handled by Stripe. LocalWeb HQ does not store your card details. For help with your website or billing, contact your website provider.</p>
    </div>
  </main>;
}
