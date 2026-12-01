"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const stages = ["awaiting_customer","setup","design","building","review","ready","live","paused"];
const payments = ["not_sent","checkout_sent","paid","refunded"];

async function getWorkspace() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) redirect("/onboarding");
  if (!["owner","admin"].includes(membership.role)) redirect("/?tab=Dashboard&error=You%20do%20not%20have%20permission");
  return { supabase, user, membership };
}

function clean(value: FormDataEntryValue | null, max = 500) {
  return String(value || "").trim().slice(0, max);
}
function validDate(value: string) { return !value || /^\d{4}-\d{2}-\d{2}$/.test(value); }

export async function createWebsiteService(formData: FormData) {
  const { supabase, user, membership } = await getWorkspace();
  const customerId = clean(formData.get("customerId"), 36);
  const domain = clean(formData.get("domain"), 253);
  const stage = clean(formData.get("stage"), 40) || "awaiting_customer";
  const paymentStatus = clean(formData.get("paymentStatus"), 40) || "not_sent";
  const priceRaw = clean(formData.get("price"), 30);
  const price = priceRaw ? Number(priceRaw) : null;
  const nextFollowUp = clean(formData.get("nextFollowUp"), 10);
  const maintenanceDue = clean(formData.get("maintenanceDue"), 10);
  const renewalDate = clean(formData.get("domainRenewalDate"), 10);
  if (!/^[0-9a-f-]{36}$/i.test(customerId) || !stages.includes(stage) || !payments.includes(paymentStatus) ||
      (price !== null && (!Number.isFinite(price) || price < 0 || price > 1000000)) ||
      !validDate(nextFollowUp) || !validDate(maintenanceDue) || !validDate(renewalDate)) {
    redirect("/?tab=Website%20Services&error=Please%20check%20the%20website%20service%20details");
  }
  const { data: customer } = await supabase.from("customers").select("id,name,status")
    .eq("id", customerId).eq("organization_id", membership.organization_id).maybeSingle();
  if (!customer || customer.status === "prospect") {
    redirect("/?tab=Website%20Services&error=Choose%20an%20existing%20business");
  }
  const { error } = await supabase.from("website_service_records").insert({
    organization_id: membership.organization_id, customer_id: customerId,
    domain: domain || null, hosting_provider: clean(formData.get("hostingProvider"),120) || null,
    domain_registrar: clean(formData.get("domainRegistrar"),120) || null,
    stage, payment_status: paymentStatus, price,
    stripe_checkout_url: clean(formData.get("stripeCheckoutUrl"),1000) || null,
    stripe_reference: clean(formData.get("stripeReference"),200) || null,
    maintenance_enabled: formData.get("maintenanceEnabled") === "on",
    maintenance_due_date: maintenanceDue || null, domain_renewal_date: renewalDate || null,
    next_follow_up: nextFollowUp || null, notes: clean(formData.get("notes"),4000) || null,
    created_by: user.id,
  });
  if (error) redirect("/?tab=Website%20Services&error=Unable%20to%20save%20website%20service");
  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id, actor_user_id: user.id,
    action: "website_service.created", entity_type: "website_service",
    details: { business_name: customer.name, domain },
  });
  revalidatePath("/");
  redirect("/?tab=Website%20Services");
}

export async function updateWebsiteService(formData: FormData) {
  const { supabase, user, membership } = await getWorkspace();
  const id = clean(formData.get("recordId"),36);
  const stage = clean(formData.get("stage"),40);
  const paymentStatus = clean(formData.get("paymentStatus"),40);
  const priceRaw = clean(formData.get("price"),30);
  const price = priceRaw ? Number(priceRaw) : null;
  const nextFollowUp = clean(formData.get("nextFollowUp"),10);
  const maintenanceDue = clean(formData.get("maintenanceDue"),10);
  const renewalDate = clean(formData.get("domainRenewalDate"),10);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !stages.includes(stage) || !payments.includes(paymentStatus) ||
      (price !== null && (!Number.isFinite(price) || price < 0 || price > 1000000)) ||
      !validDate(nextFollowUp) || !validDate(maintenanceDue) || !validDate(renewalDate)) {
    redirect("/?tab=Website%20Services&error=Please%20check%20the%20website%20service%20details");
  }
  const { error } = await supabase.from("website_service_records").update({
    domain: clean(formData.get("domain"),253) || null,
    hosting_provider: clean(formData.get("hostingProvider"),120) || null,
    domain_registrar: clean(formData.get("domainRegistrar"),120) || null,
    stage, payment_status: paymentStatus, price,
    stripe_checkout_url: clean(formData.get("stripeCheckoutUrl"),1000) || null,
    stripe_reference: clean(formData.get("stripeReference"),200) || null,
    maintenance_enabled: formData.get("maintenanceEnabled") === "on",
    maintenance_due_date: maintenanceDue || null, domain_renewal_date: renewalDate || null,
    next_follow_up: nextFollowUp || null, notes: clean(formData.get("notes"),4000) || null,
    updated_at: new Date().toISOString(),
  }).eq("id",id).eq("organization_id",membership.organization_id);
  if (error) redirect("/?tab=Website%20Services&error=Unable%20to%20update%20website%20service");
  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id, actor_user_id: user.id,
    action: "website_service.updated", entity_type: "website_service", entity_id: id,
  });
  revalidatePath("/");
  redirect("/?tab=Website%20Services");
}

export async function deleteWebsiteService(formData: FormData) {
  const { supabase, user, membership } = await getWorkspace();
  const id = clean(formData.get("recordId"),36);
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/?tab=Website%20Services");
  const { error } = await supabase.from("website_service_records").delete()
    .eq("id",id).eq("organization_id",membership.organization_id);
  if (error) redirect("/?tab=Website%20Services&error=Unable%20to%20delete%20record");
  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id, actor_user_id: user.id,
    action: "website_service.deleted", entity_type: "website_service", entity_id: id,
  });
  revalidatePath("/");
  redirect("/?tab=Website%20Services");
}
