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

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
