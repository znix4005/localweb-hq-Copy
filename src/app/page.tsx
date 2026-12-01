import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardClient from "./dashboard-client";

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
  const allowedTabs = ["Dashboard", "Websites", "Businesses", "Prospects", "Projects", "Operations", "Users", "Import CSV"];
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
  if (initialPage === "Users" && membership.role !== "owner") redirect("/");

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

  const [websitesResult, projectsResult, activityResult] = await Promise.all([
    supabase
      .from("websites")
      .select("id, name, domain, status, hosting_provider, repository_url, deployment_url, customer_id, monitor_enabled, last_check_at, last_status_code, last_response_ms, last_error")
      .eq("organization_id", membership.organization_id)
      .order("created_at", { ascending: false }),
    supabase
      .from("projects")
      .select("id, name, description, status, priority, customer_id, website_id")
      .eq("organization_id", membership.organization_id)
      .order("created_at", { ascending: false }),
    supabase
      .from("activity_logs")
      .select("action, entity_type, details, created_at")
      .eq("organization_id", membership.organization_id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const websites = (websitesResult.data ?? []).map((site) => ({
    id: site.id,
    name: site.name,
    domain: site.domain || "",
    status: site.status,
    hosting_provider: site.hosting_provider || "",
    repository_url: site.repository_url || "",
    deployment_url: site.deployment_url || "",
    customer_id: site.customer_id,
    monitor_enabled: site.monitor_enabled ?? false,
    last_check_at: site.last_check_at,
    last_status_code: site.last_status_code,
    last_response_ms: site.last_response_ms,
    last_error: site.last_error || "",
  }));

  const projects = (projectsResult.data ?? []).map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description || "",
    status: project.status,
    priority: project.priority,
    customer_id: project.customer_id,
    website_id: project.website_id,
    customer_name: customers.find((customer) => customer.id === project.customer_id)?.business || "",
    website_name: websites.find((website) => website.id === project.website_id)?.name || "",
  }));

  const initialActivity = (activityResult.data ?? []).map((entry) => {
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
      initialProspects={prospects}
      initialActivity={initialActivity}
      websites={websites}
      projects={projects}
      websiteCount={websites.length}
      projectCount={projects.length}
      initialError={params.error}
      initialPage={initialPage}
    />
  );
}
