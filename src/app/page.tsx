import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardClient from "./dashboard-client";
import { hasStripeConfiguration } from "@/lib/stripe";

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; tab?: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
      <DashboardGate searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardGate({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; tab?: string }>;
}) {
  const params = await searchParams;
  const allowedTabs = ["Dashboard", "Businesses", "Prospects", "Payments", "Settings", "Import CSV"];
  const initialPage = allowedTabs.includes(params.tab || "") ? params.tab! : "Dashboard";
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("organization_memberships")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    return (
      <main className="min-h-screen bg-[#090d12] p-8 text-white">
        <h1 className="text-xl font-semibold">We couldn&apos;t load your workspace.</h1>
        <p className="mt-2 text-sm text-slate-400">
          Please refresh. If this continues, check the Supabase database connection and organization membership policies.
        </p>
      </main>
    );
  }

  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner") redirect("/login?error=This%20workspace%20is%20restricted%20to%20the%20owner.");

  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", membership.organization_id)
    .single();

  if (organizationError || !organization) {
    return (
      <main className="min-h-screen bg-[#090d12] p-8 text-white">
        <h1 className="text-xl font-semibold">Workspace information unavailable.</h1>
        <p className="mt-2 text-sm text-slate-400">
          Your account is signed in, but its organization could not be loaded.
        </p>
      </main>
    );
  }

  const { data: customerRows, error: customersError } = await supabase
    .from("customers")
    .select("id, name, contact_name, email, phone, status, notes, website, address, industry, lead_source, prospect_stage, follow_up_date")
    .eq("organization_id", membership.organization_id)
    .order("created_at", { ascending: false });

  const prospectRows = (customerRows ?? []).filter((customer) => customer.status === "prospect");
  const prospects = prospectRows.map((p) => ({ id:p.id, business:p.name, contact_name:p.contact_name || "", email:p.email || "", phone:p.phone || "", website:p.website || "", address:p.address || "", industry:p.industry || "", lead_source:p.lead_source || "", prospect_stage:p.prospect_stage || "new", follow_up_date:p.follow_up_date || "", notes:p.notes || "" }));
  const customers = customersError ? [] : (customerRows ?? []).filter((customer) => customer.status !== "prospect").map((customer) => ({
    id: customer.id,
    name: customer.contact_name || customer.name,
    business: customer.name,
    email: customer.email || "",
    phone: customer.phone || "",
    status: customer.status || "active",
    notes: customer.notes || "",
  }));
  const businessOptions = customersError ? [] : (customerRows ?? []).filter((customer) => customer.status !== "prospect").map((customer) => ({
    id: customer.id, name: customer.name, contact_name: customer.contact_name || "", email: customer.email || "",
  }));
  const { data: htmlPageRows } = await supabase.from("website_html_pages").select("id,customer_id,file_name,page_path,storage_path,version,is_current,site_type,created_at").eq("organization_id", membership.organization_id).order("created_at", { ascending: false });
  const initialHtmlPages = (htmlPageRows ?? []).map((p) => ({ id:p.id, customer_id:p.customer_id, file_name:p.file_name, page_path:p.page_path, storage_path:p.storage_path, version:p.version, is_current:p.is_current, site_type:p.site_type, created_at:p.created_at }));

  const { data: serviceRows } = await supabase.from("website_service_records").select("*")
    .eq("organization_id", membership.organization_id).order("updated_at", { ascending: false });
  const customerById = new Map((customerRows ?? []).map((customer) => [customer.id, customer]));
  const initialWebsiteServices = (serviceRows ?? []).map((record) => {
    const business = customerById.get(record.customer_id);
    return {
      id: record.id, customer_id: record.customer_id, business_name: business?.name || "Unknown business",
      contact_name: business?.contact_name || "", email: business?.email || "", domain: record.domain || "",
      hosting_provider: record.hosting_provider || "", domain_registrar: record.domain_registrar || "",
      stage: record.stage, payment_status: record.payment_status, price: record.price == null ? null : Number(record.price),
      stripe_checkout_url: record.stripe_checkout_url || "", stripe_reference: record.stripe_reference || "",
      maintenance_enabled: record.maintenance_enabled, maintenance_due_date: record.maintenance_due_date || "",
      domain_renewal_date: record.domain_renewal_date || "", next_follow_up: record.next_follow_up || "",
      notes: record.notes || "", updated_at: record.updated_at,
    };
  });

  const { data: paymentRows } = await supabase.from("stripe_payments").select("*")
    .eq("organization_id", membership.organization_id).order("created_at", { ascending: false }).limit(200);
  const initialPayments = (paymentRows ?? []).map((p) => ({
    id:p.id, business_name:customerById.get(p.customer_id)?.name || "Unknown business",
    amount_total:Number(p.amount_total || 0), amount_refunded:Number(p.amount_refunded || 0),
    currency:p.currency || "usd", status:p.status, payment_type:p.payment_type || "website",
    payment_stage:p.payment_stage || "", description:p.description || "", created_at:p.created_at, paid_at:p.paid_at,
  }));
  const { data: subscriptionRows } = await supabase.from("billing_subscriptions").select("*")
    .eq("organization_id", membership.organization_id).order("created_at", { ascending: false });
  const initialSubscriptions = (subscriptionRows ?? []).map((s) => ({
    id:s.id, business_name:customerById.get(s.customer_id)?.name || "Unknown business",
    product_type:s.product_type, status:s.status, price_amount:s.price_amount == null ? null : Number(s.price_amount),
    currency:s.currency || "usd", interval:s.interval || null, current_period_end:s.current_period_end,
    cancel_at_period_end:s.cancel_at_period_end,
  }));

  const { data: activityRows } = await supabase
    .from("activity_logs")
    .select("action, entity_type, details, created_at")
    .eq("organization_id", membership.organization_id)
    .order("created_at", { ascending: false })
    .limit(8);

  const initialActivity = (activityRows ?? []).map((entry) => {
    const created = entry.action === "customer.created";
    const removed = entry.action === "customer.deleted";
    const changeRequest = entry.action === "change_request.submitted";
    const details = entry.details as Record<string, unknown> | null;
    const businessName = String(details?.business_name ?? details?.website_name ?? (changeRequest ? "Website change request" : "Customer record"));

    return {
      date: new Date(entry.created_at).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
      icon: entry.entity_type === "customer" ? "♙" : "◎",
      title: created ? "Customer added" : removed ? "Customer removed" : changeRequest ? "Customer change requested" : entry.action,
      detail: businessName,
      amount: created ? "NEW" : removed ? "REMOVED" : "LOG",
      positive: created,
    };
  });

  return (
    <DashboardClient
      userEmail={user.user_metadata?.full_name || user.email || "Account"}
      isOwner={membership.role === "owner"}
      canManage={membership.role === "owner" || membership.role === "admin"}
      organizationName={organization.name}
      initialCustomers={customers}
      initialHtmlPages={initialHtmlPages}
      initialProspects={prospects}
      initialWebsiteServices={initialWebsiteServices}
      businessOptions={businessOptions}
      initialPayments={initialPayments}
      initialSubscriptions={initialSubscriptions}
      stripeConfigured={await hasStripeConfiguration()}
      initialActivity={initialActivity}
      initialError={params.error}
      initialPage={initialPage}
    />
  );
}
