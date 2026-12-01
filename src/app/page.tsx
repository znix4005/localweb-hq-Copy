import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardClient from "./dashboard-client";

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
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
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("organization_memberships")
    .select("organization_id")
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
    .select("id, name, contact_name, email, phone")
    .eq("organization_id", membership.organization_id)
    .order("created_at", { ascending: false });

  const customers = customersError ? [] : (customerRows ?? []).map((customer) => ({
    id: customer.id,
    name: customer.contact_name || customer.name,
    business: customer.name,
    email: customer.email || "",
    phone: customer.phone || "",
  }));

  const [websitesResult, projectsResult, activityResult] = await Promise.all([
    supabase
      .from("websites")
      .select("id, name, domain, status, hosting_provider, repository_url, deployment_url, customer_id")
      .eq("organization_id", membership.organization_id)
      .order("created_at", { ascending: false }),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", membership.organization_id),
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
  }));

  const initialActivity = (activityResult.data ?? []).map((entry) => {
    const created = entry.action === "customer.created";
    const removed = entry.action === "customer.deleted";
    const businessName = String(
      (entry.details as Record<string, unknown> | null)?.business_name ?? "Customer record"
    );

    return {
      date: new Date(entry.created_at).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
      icon: entry.entity_type === "customer" ? "♙" : "◎",
      title: created ? "Customer added" : removed ? "Customer removed" : entry.action,
      detail: businessName,
      amount: created ? "NEW" : removed ? "REMOVED" : "LOG",
      positive: created,
    };
  });

  return (
    <DashboardClient
      userEmail={user.email ?? "Account"}
      organizationName={organization.name}
      initialCustomers={customers}
      initialActivity={initialActivity}
      websites={websites}
      websiteCount={websites.length}
      projectCount={projectsResult.count ?? 0}
      initialError={params.error}
    />
  );
}
