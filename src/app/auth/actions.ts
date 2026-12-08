"use server";

import { randomUUID } from "node:crypto";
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

export async function signup(_formData: FormData) {
  // Public registration is disabled. Only the workspace owner may provision users.
  void _formData;
  redirect("/login?error=Account%20creation%20is%20disabled.%20Contact%20the%20workspace%20owner.");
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

function workspacePath(formData: FormData) {
  const allowed = ["Dashboard", "Businesses", "Prospects", "Website Services", "Payments", "Users", "Import CSV"];
  const requested = String(formData.get("returnTo") || "Dashboard");
  const tab = allowed.includes(requested) ? requested : "Dashboard";
  return `/?tab=${encodeURIComponent(tab)}`;
}

export async function createCustomer(formData: FormData) {
  const contactName = String(formData.get("contactName") || "").trim();
  const businessName = String(formData.get("businessName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const phone = String(formData.get("phone") || "").trim();

  if (!contactName || !businessName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || contactName.length > 160 || businessName.length > 160) {
    redirect("/?error=Please%20enter%20valid%20customer%20details");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id,role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/onboarding");
  if (!["owner", "admin"].includes(membership.role)) redirect("/?tab=Businesses&error=Permission%20denied");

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
  redirect(workspacePath(formData));
}

export async function updateCustomer(formData: FormData) {
  const id = String(formData.get("customerId") || "");
  const contactName = String(formData.get("contactName") || "").trim();
  const businessName = String(formData.get("businessName") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const phone = String(formData.get("phone") || "").trim();
  const status = String(formData.get("status") || "active");
  const notes = String(formData.get("notes") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id) || !contactName || !businessName ||
      contactName.length > 160 || businessName.length > 160 || email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      phone.length > 40 || notes.length > 4000 || !["active","inactive","prospect"].includes(status)) {
    redirect("/?tab=Businesses&error=Please%20enter%20valid%20business%20details");
  }
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");
  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) redirect("/onboarding");
  if (!["owner","admin"].includes(membership.role)) redirect("/?tab=Businesses&error=You%20do%20not%20have%20permission%20to%20edit%20businesses");
  const { error } = await supabase.from("customers").update({
    name: businessName, contact_name: contactName, email, phone: phone || null,
    status, notes: notes || null,
  }).eq("id", id).eq("organization_id", membership.organization_id);
  if (error) redirect("/?tab=Businesses&error=Unable%20to%20update%20business");
  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id, actor_user_id: user.id,
    action: "customer.updated", entity_type: "customer", entity_id: id,
    details: { business_name: businessName, status },
  });
  revalidatePath("/");
  redirect(workspacePath(formData));
}

export async function deleteCustomer(formData: FormData) {
  const id = String(formData.get("customerId") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/");

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("organization_id,role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/onboarding");
  if (!["owner", "admin"].includes(membership.role)) redirect("/?tab=Businesses&error=Permission%20denied");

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
  redirect(workspacePath(formData));
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
