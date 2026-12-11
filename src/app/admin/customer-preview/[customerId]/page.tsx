import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import CustomerPortalDashboard from "@/app/portal/customer-portal-dashboard";

export const instant = false;

export default async function CustomerPortalPreviewPage({ params }: { params: Promise<{ customerId: string }> }) {
  const { customerId } = await params;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");

  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).eq("role", "owner").limit(1).maybeSingle();
  if (!membership) redirect("/");

  const admin = createAdminClient();
  const [{ data: business, error: businessError }, { data: services }, { data: payments }, { data: subscriptions }] = await Promise.all([
    admin.from("customers").select("id,name,contact_name,email")
      .eq("id", customerId).eq("organization_id", membership.organization_id).neq("status", "prospect").maybeSingle(),
    admin.from("website_service_records").select("id,domain,hosting_provider,domain_registrar,stage,price,maintenance_enabled,maintenance_due_date,domain_renewal_date,updated_at")
      .eq("organization_id", membership.organization_id).eq("customer_id", customerId).order("updated_at", { ascending: false }),
    admin.from("stripe_payments").select("id,website_service_id,payment_type,description,amount_total,amount_refunded,currency,status,created_at,paid_at")
      .eq("organization_id", membership.organization_id).eq("customer_id", customerId).order("created_at", { ascending: false }).limit(100),
    admin.from("billing_subscriptions").select("id,product_type,status,price_amount,currency,interval,current_period_end,cancel_at_period_end")
      .eq("organization_id", membership.organization_id).eq("customer_id", customerId).order("created_at", { ascending: false }),
  ]);

  if (!business) return <main className="min-h-screen bg-[#090d12] p-8 text-white">
    <h1 className="text-xl font-semibold">We couldn&apos;t load this customer preview.</h1>
    <p className="mt-2 text-sm text-slate-400">{businessError?.message || "The business may have been removed or may not belong to your organization."}</p>
    <Link href="/?tab=Businesses" className="mt-5 inline-block text-sm text-[#25b99b] underline">Back to businesses</Link>
  </main>;

  const serviceData = (services || []).map(service => {
    const related = (payments || []).filter(p => p.website_service_id === service.id && ["paid", "partially_refunded", "refunded"].includes(p.status));
    const paid = related.reduce((sum, p) => sum + Number(p.amount_total || 0) - Number(p.amount_refunded || 0), 0);
    const total = service.price == null ? null : Math.round(Number(service.price) * 100);
    return { ...service, price: service.price == null ? null : Number(service.price), amount_paid: paid, amount_due: total == null ? null : Math.max(0, total - paid) };
  });

  return <>
    <div className="border-b border-amber-400/20 bg-amber-400/10 px-5 py-3 text-center text-xs text-amber-200">
      ADMIN PREVIEW · You are viewing the customer experience for {business.name}. Checkout is disabled in preview mode.
      <Link href="/?tab=Businesses" className="ml-3 underline underline-offset-2">Back to businesses</Link>
    </div>
    <CustomerPortalDashboard
      businessName={business.name}
      contactName={business.contact_name || ""}
      email={business.email || ""}
      customerId={business.id}
      otherBusinessCount={0}
      services={serviceData}
      payments={(payments || []).map(p => ({ ...p, amount_total: Number(p.amount_total || 0), amount_refunded: Number(p.amount_refunded || 0) }))}
      subscriptions={(subscriptions || []).map(s => ({ ...s, price_amount: s.price_amount == null ? null : Number(s.price_amount) }))}
      paymentState=""
      welcome={false}
      previewMode
      logoutAction={async () => { "use server"; redirect("/?tab=Businesses"); }}
    />
  </>;
}
