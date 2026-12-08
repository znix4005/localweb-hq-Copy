import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import CustomerPortalDashboard from "./customer-portal-dashboard";
import { customerPortalLogout, setCustomerPortalPassword } from "@/app/auth/customer-portal-actions";

export default function CustomerPortalPage({ searchParams }: {
  searchParams: Promise<{ payment?: string; password?: string; welcome?: string }>;
}) {
  return <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
    <PortalContent searchParams={searchParams} />
  </Suspense>;
}

async function PortalContent({ searchParams }: {
  searchParams: Promise<{ payment?: string; password?: string; welcome?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?customer=1");

  const admin = createAdminClient();
  const { data: portal } = await admin.from("customer_portal_accounts")
    .select("organization_id,customer_id,email,active,password_set")
    .eq("user_id", user.id).maybeSingle();
  if (!portal?.active) {
    await supabase.auth.signOut();
    redirect("/login?customer=1&error=Customer%20portal%20access%20is%20not%20active");
  }

  if (!portal.password_set) {
    return <main className="flex min-h-screen items-center justify-center bg-[#090d12] p-5 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111820] p-7">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#25b99b]">One-time setup</p>
        <h1 className="mt-3 text-2xl font-semibold">Create your portal password</h1>
        <p className="mt-2 text-xs leading-5 text-slate-400">If you received an earlier portal invitation, finish setting up your password here. For new access or a reset, contact your website provider.</p>
        {params.password === "invalid" && <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-xs text-red-300">Passwords must match and be at least 10 characters.</p>}
        {params.password === "failed" && <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-xs text-red-300">We could not save that password. Please try again.</p>}
        <form action={setCustomerPortalPassword} className="mt-5 space-y-3">
          <input name="password" type="password" minLength={10} maxLength={72} required autoComplete="new-password" placeholder="Create password (10+ characters)" className="w-full rounded-lg border border-white/10 bg-[#090d12] px-4 py-3 text-sm outline-none focus:border-[#25b99b]"/>
          <input name="confirmPassword" type="password" minLength={10} maxLength={72} required autoComplete="new-password" placeholder="Confirm password" className="w-full rounded-lg border border-white/10 bg-[#090d12] px-4 py-3 text-sm outline-none focus:border-[#25b99b]"/>
          <button className="w-full rounded-lg bg-[#25b99b] py-3 text-sm font-semibold text-[#07130f]">Save password and continue</button>
        </form>
      </section>
    </main>;
  }

  const [{ data: business }, { data: services }, { data: payments }, { data: subscriptions }] = await Promise.all([
    admin.from("customers").select("name,contact_name,email").eq("id", portal.customer_id).eq("organization_id", portal.organization_id).maybeSingle(),
    admin.from("website_service_records").select("id,domain,hosting_provider,domain_registrar,stage,price,maintenance_enabled,maintenance_due_date,domain_renewal_date,updated_at").eq("organization_id", portal.organization_id).eq("customer_id", portal.customer_id).order("updated_at", { ascending: false }),
    admin.from("stripe_payments").select("id,website_service_id,payment_type,description,amount_total,amount_refunded,currency,status,created_at,paid_at").eq("organization_id", portal.organization_id).eq("customer_id", portal.customer_id).order("created_at", { ascending: false }).limit(100),
    admin.from("billing_subscriptions").select("id,product_type,status,price_amount,currency,interval,current_period_end,cancel_at_period_end").eq("organization_id", portal.organization_id).eq("customer_id", portal.customer_id).order("created_at", { ascending: false }),
  ]);

  if (!business) redirect("/login?customer=1&error=Business%20account%20not%20found");
  const serviceData = (services || []).map(service => {
    const related = (payments || []).filter(p => p.website_service_id === service.id && ["paid","partially_refunded","refunded"].includes(p.status));
    const paid = related.reduce((sum,p) => sum + Number(p.amount_total || 0) - Number(p.amount_refunded || 0), 0);
    const total = service.price == null ? null : Math.round(Number(service.price) * 100);
    return {...service, price: service.price == null ? null : Number(service.price), amount_paid: paid, amount_due: total == null ? null : Math.max(0,total-paid)};
  });

  return <CustomerPortalDashboard
    businessName={business.name}
    contactName={business.contact_name || ""}
    email={portal.email}
    services={serviceData}
    payments={(payments || []).map(p => ({...p, amount_total:Number(p.amount_total || 0),amount_refunded:Number(p.amount_refunded || 0)}))}
    subscriptions={(subscriptions || []).map(s => ({...s,price_amount:s.price_amount == null ? null : Number(s.price_amount)}))}
    paymentState={params.payment || ""}
    welcome={params.welcome === "1"}
    logoutAction={customerPortalLogout}
  />;
}
