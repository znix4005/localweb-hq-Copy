"use client";

type Payment = {
  id: string; business_name: string; amount_total: number; amount_refunded: number;
  currency: string; status: string; payment_type: string; payment_stage: string;
  description: string; created_at: string; paid_at: string | null;
};
type Subscription = {
  id: string; business_name: string; product_type: string; status: string;
  price_amount: number | null; currency: string; interval: string | null;
  current_period_end: string | null; cancel_at_period_end: boolean;
};
const money = (amount:number,currency:string) => new Intl.NumberFormat("en-US",{style:"currency",currency:(currency||"usd").toUpperCase()}).format(amount/100);
const label = (s:string) => s.replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());

export default function PaymentsPanel({payments,subscriptions,connected,onOpenSettings}:{payments:Payment[];subscriptions:Subscription[];connected:boolean;onOpenSettings:()=>void}) {
  const collected = payments.filter(p=>p.status==="paid").reduce((s,p)=>s+Number(p.amount_total||0)-Number(p.amount_refunded||0),0);
  const outstanding = payments.filter(p=>["pending","failed","unpaid"].includes(p.status)).reduce((s,p)=>s+Number(p.amount_total||0),0);
  const recurring = subscriptions.filter(s=>s.status==="active").reduce((s,p)=>s+Number(p.price_amount||0),0);
  return <div className="space-y-6 p-5 sm:p-8">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Money & billing</p><h2 className="mt-2 text-2xl font-semibold">Payments</h2><p className="mt-1 text-xs text-slate-400">Stripe payment activity connected to your business records.</p></div><button onClick={onOpenSettings} className="rounded-lg border border-[#25b99b]/30 px-4 py-2.5 text-xs font-medium text-[#7ce2c9] hover:bg-[#25b99b]/10">Configure Stripe</button></div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[[ "Collected",money(collected,"usd") ],[ "Outstanding",money(outstanding,"usd") ],[ "Active subscriptions",subscriptions.filter(s=>s.status==="active").length ],[ "Monthly recurring",money(recurring,"usd") ]].map(([title,value])=><div key={title} className="rounded-xl border border-white/[0.06] bg-[#191f28] p-4"><p className="text-[10px] text-slate-500">{title}</p><p className="mt-2 text-xl font-semibold">{value}</p></div>)}
    </div>
    <div className={`rounded-xl border p-4 text-xs ${connected?"border-[#25b99b]/20 bg-[#25b99b]/5 text-[#7ce2c9]":"border-amber-400/20 bg-amber-400/5 text-amber-200"}`}>
      {connected ? "Stripe keys are saved. Payments will sync here after you register the webhook endpoint shown in Settings." : "Stripe is not connected yet. Open Settings to add your Stripe API key and webhook signing secret."}
    </div>
    <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#191f28]">
      <div className="border-b border-white/[0.06] p-4"><h3 className="text-sm font-semibold">Payment history</h3><p className="mt-1 text-[10px] text-slate-500">Successful, pending, failed and refunded transactions</p></div>
      {payments.length===0?<p className="p-10 text-center text-xs text-slate-500">No Stripe payments have synced yet.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-[9px] uppercase text-slate-500"><tr><th className="p-4">Business</th><th className="p-4">Payment</th><th className="p-4">Amount</th><th className="p-4">Status</th><th className="p-4">Date</th></tr></thead><tbody>{payments.map(p=><tr key={p.id} className="border-t border-white/[0.06]"><td className="p-4 font-medium">{p.business_name}</td><td className="p-4 text-slate-400">{label(p.payment_type)}{p.payment_stage?" · "+label(p.payment_stage):""}</td><td className="p-4">{money(p.amount_total,p.currency)}{p.amount_refunded>0?<span className="block text-[10px] text-amber-300">Refunded {money(p.amount_refunded,p.currency)}</span>:null}</td><td className="p-4"><span className="rounded-full bg-white/[0.06] px-2 py-1 capitalize">{label(p.status)}</span></td><td className="p-4 text-slate-500">{new Date(p.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#191f28]">
      <div className="border-b border-white/[0.06] p-4"><h3 className="text-sm font-semibold">Subscriptions</h3><p className="mt-1 text-[10px] text-slate-500">Recurring hosting and maintenance billing</p></div>
      {subscriptions.length===0?<p className="p-8 text-center text-xs text-slate-500">No subscriptions have synced yet.</p>:<div className="divide-y divide-white/[0.06]">{subscriptions.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="text-xs font-medium">{s.business_name}</p><p className="mt-1 text-[10px] text-slate-500">{label(s.product_type)} · {s.interval||"Recurring"} · {s.current_period_end?"Next period ends "+new Date(s.current_period_end).toLocaleDateString():""}</p></div><div className="text-right"><p className="text-xs">{s.price_amount==null?"—":money(s.price_amount,s.currency)+"/"+(s.interval||"period")}</p><p className="mt-1 text-[10px] capitalize text-slate-400">{label(s.status)}{s.cancel_at_period_end?" · Cancels at period end":""}</p></div></div>)}</div>}
    </section>
  </div>;
}
