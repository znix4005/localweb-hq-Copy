"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function customerPortalLogin(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  if (!email || !password) redirect("/login?customer=1&error=Enter%20your%20email%20and%20password");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?customer=1&error=Email%20or%20password%20is%20incorrect");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?customer=1&error=Unable%20to%20verify%20your%20account");
  const admin = createAdminClient();
  const { data: accounts } = await admin.from("customer_portal_accounts")
    .select("active").eq("user_id", user.id).eq("active", true).limit(1);
  if (!accounts?.length) {
    await supabase.auth.signOut();
    redirect("/login?customer=1&error=This%20account%20does%20not%20have%20customer%20portal%20access");
  }
  redirect("/portal");
}

export async function customerPortalLogout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login?customer=1");
}

export async function setCustomerPortalPassword(formData: FormData) {
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirmPassword") || "");
  if (password.length < 10 || password.length > 72 || password !== confirm) {
    redirect("/portal?password=invalid");
  }
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login?customer=1");
  const admin = createAdminClient();
  const { data: accounts } = await admin.from("customer_portal_accounts")
    .select("id").eq("user_id", user.id).eq("active", true).limit(1);
  if (!accounts?.length) redirect("/login?customer=1");
  const { error: passwordError } = await supabase.auth.updateUser({ password });
  if (passwordError) redirect("/portal?password=failed");
  const { error: updateError } = await admin.from("customer_portal_accounts")
    .update({ password_set: true, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  if (updateError) redirect("/portal?password=failed");
  redirect("/portal?welcome=1");
}
