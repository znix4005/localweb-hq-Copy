"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function login(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    redirect("/login?error=Please%20enter%20your%20email%20and%20password");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect(`/login?error=${encodeURIComponent("Email or password is incorrect.")}`);
  }

  redirect("/");
}

export async function signup(formData: FormData) {
  const fullName = String(formData.get("fullName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!fullName || !email || !password) {
    redirect("/signup?error=Please%20complete%20all%20fields");
  }

  if (fullName.length > 120 || password.length < 8 || password.length > 128) {
    redirect("/signup?error=Use%20a%20name%20under%20120%20characters%20and%20a%20password%20of%208%20to%20128%20characters");
  }

  const headerStore = await headers();
  const origin = headerStore.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
    },
  });

  if (error) {
    redirect(`/signup?error=${encodeURIComponent(error.message)}`);
  }

  if (data.session) {
    redirect("/onboarding");
  }

  redirect("/login?message=Account%20created.%20Check%20your%20email%20to%20confirm%20your%20account%2C%20then%20sign%20in.");
}

export async function createOrganization(formData: FormData) {
  const name = String(formData.get("organizationName") || "").trim();

  if (name.length < 2 || name.length > 120) {
    redirect("/onboarding?error=Organization%20name%20must%20be%202%20to%20120%20characters");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) redirect("/login");

  const { data: existingMembership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (existingMembership) redirect("/");

  const baseSlug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "workspace";

  const slug = `${baseSlug}-${randomUUID().slice(0, 6)}`;

  const { error } = await supabase.from("organizations").insert({
    name,
    slug,
    created_by: user.id,
  });

  if (error) {
    redirect(`/onboarding?error=${encodeURIComponent("We couldn't create your workspace. Please try again.")}`);
  }

  redirect("/");
}

export async function createCustomer(formData: FormData) {
  const contactName = String(formData.get("contactName") || "").trim();
  const businessName = String(formData.get("businessName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const phone = String(formData.get("phone") || "").trim();

  if (!contactName || !businessName || !email || contactName.length > 160 || businessName.length > 160) {
    redirect("/?error=Please%20enter%20valid%20customer%20details");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/onboarding");

  const { data: customer, error } = await supabase
    .from("customers")
    .insert({
      organization_id: membership.organization_id,
      name: businessName,
      contact_name: contactName,
      email,
      phone: phone || null,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !customer) {
    redirect("/?error=Unable%20to%20save%20customer.%20Check%20workspace%20permissions.");
  }

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "customer.created",
    entity_type: "customer",
    entity_id: customer.id,
    details: { business_name: businessName },
  });

  revalidatePath("/");
  redirect("/");
}

export async function deleteCustomer(formData: FormData) {
  const id = String(formData.get("customerId") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/onboarding");

  const { error } = await supabase
    .from("customers")
    .delete()
    .eq("id", id)
    .eq("organization_id", membership.organization_id);

  if (error) redirect("/?error=Unable%20to%20delete%20customer");

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "customer.deleted",
    entity_type: "customer",
    entity_id: id,
  });

  revalidatePath("/");
  redirect("/");
}

export async function createWebsite(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const customerId = String(formData.get("customerId") || "").trim() || null;
  const domain = String(formData.get("domain") || "").trim().toLowerCase();
  const hostingProvider = String(formData.get("hostingProvider") || "").trim();
  const repositoryUrl = String(formData.get("repositoryUrl") || "").trim();
  const deploymentUrl = String(formData.get("deploymentUrl") || "").trim();

  const validOptionalUrl = (value: string) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  };

  if (!name || name.length > 160 || domain.length > 253 ||
      hostingProvider.length > 120 || !validOptionalUrl(repositoryUrl) ||
      !validOptionalUrl(deploymentUrl)) {
    redirect("/?error=Please%20enter%20valid%20website%20details");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/onboarding");

  const { data: website, error } = await supabase
    .from("websites")
    .insert({
      organization_id: membership.organization_id,
      customer_id: customerId,
      name,
      domain: domain || null,
      hosting_provider: hostingProvider || null,
      repository_url: repositoryUrl || null,
      deployment_url: deploymentUrl || null,
      status: "draft",
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !website) {
    redirect("/?error=Unable%20to%20save%20website.%20Check%20the%20customer%20and%20workspace.");
  }

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "website.created",
    entity_type: "website",
    entity_id: website.id,
    details: { website_name: name, domain },
  });

  revalidatePath("/");
  redirect("/");
}

export async function updateWebsiteStatus(formData: FormData) {
  const id = String(formData.get("websiteId") || "");
  const status = String(formData.get("status") || "");
  const allowed = ["draft", "preview", "live", "paused", "archived"];
  if (!/^[0-9a-f-]{36}$/i.test(id) || !allowed.includes(status)) redirect("/");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/onboarding");

  const { error } = await supabase
    .from("websites")
    .update({ status })
    .eq("id", id)
    .eq("organization_id", membership.organization_id);
  if (error) redirect("/?error=Unable%20to%20update%20website%20status");

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "website.status_updated",
    entity_type: "website",
    entity_id: id,
    details: { status },
  });

  revalidatePath("/");
  redirect("/");
}

export async function deleteWebsite(formData: FormData) {
  const id = String(formData.get("websiteId") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/onboarding");

  const { error } = await supabase
    .from("websites")
    .delete()
    .eq("id", id)
    .eq("organization_id", membership.organization_id);
  if (error) redirect("/?error=Unable%20to%20delete%20website");

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "website.deleted",
    entity_type: "website",
    entity_id: id,
  });

  revalidatePath("/");
  redirect("/");
}

export async function createProject(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const customerId = String(formData.get("customerId") || "").trim() || null;
  const websiteId = String(formData.get("websiteId") || "").trim() || null;
  const status = String(formData.get("status") || "planned");
  const priority = String(formData.get("priority") || "normal");
  const allowedStatuses = ["planned", "in_progress", "review", "completed"];
  const allowedPriorities = ["low", "normal", "high", "urgent"];

  if (!name || name.length > 160 || description.length > 2000 ||
      !allowedStatuses.includes(status) || !allowedPriorities.includes(priority)) {
    redirect("/?error=Please%20enter%20valid%20project%20details");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/onboarding");

  if (websiteId) {
    const { data: website } = await supabase
      .from("websites")
      .select("id, customer_id")
      .eq("id", websiteId)
      .eq("organization_id", membership.organization_id)
      .maybeSingle();
    if (!website || (customerId && website.customer_id && website.customer_id !== customerId)) {
      redirect("/?error=The%20selected%20website%20does%20not%20match%20that%20customer");
    }
  }

  const { data: project, error } = await supabase
    .from("projects")
    .insert({
      organization_id: membership.organization_id,
      customer_id: customerId,
      website_id: websiteId,
      name,
      description: description || null,
      status,
      priority,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !project) {
    redirect("/?error=Unable%20to%20save%20project.%20Check%20the%20customer%20and%20website.");
  }

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "project.created",
    entity_type: "project",
    entity_id: project.id,
    details: { project_name: name, status, priority },
  });

  revalidatePath("/");
  redirect("/");
}

export async function updateProject(formData: FormData) {
  const id = String(formData.get("projectId") || "");
  const status = String(formData.get("status") || "");
  const priority = String(formData.get("priority") || "");
  const allowedStatuses = ["planned", "in_progress", "review", "completed", "cancelled"];
  const allowedPriorities = ["low", "normal", "high", "urgent"];
  if (!/^[0-9a-f-]{36}$/i.test(id) || !allowedStatuses.includes(status) ||
      !allowedPriorities.includes(priority)) redirect("/");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/onboarding");

  const { error } = await supabase
    .from("projects")
    .update({ status, priority })
    .eq("id", id)
    .eq("organization_id", membership.organization_id);
  if (error) redirect("/?error=Unable%20to%20update%20project");

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "project.updated",
    entity_type: "project",
    entity_id: id,
    details: { status, priority },
  });

  revalidatePath("/");
  redirect("/");
}

export async function deleteProject(formData: FormData) {
  const id = String(formData.get("projectId") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) redirect("/onboarding");

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .eq("organization_id", membership.organization_id);
  if (error) redirect("/?error=Unable%20to%20delete%20project");

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id,
    actor_user_id: user.id,
    action: "project.deleted",
    entity_type: "project",
    entity_id: id,
  });

  revalidatePath("/");
  redirect("/");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
