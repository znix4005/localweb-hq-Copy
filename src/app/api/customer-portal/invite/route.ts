import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

async function ownerContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id").eq("user_id", user.id).eq("role", "owner").maybeSingle();
  if (!membership) return { response: NextResponse.json({ error: "Only the owner can manage customer logins." }, { status: 403 }) };
  return { user, organizationId: membership.organization_id, admin: createAdminClient() };
}

function temporaryPassword() {
  return randomBytes(18).toString("base64url");
}

export async function POST(request: NextRequest) {
  const context = await ownerContext();
  if ("response" in context) return context.response;

  let body: { action?: unknown; customerId?: unknown; password?: unknown };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const customerId = typeof body.customerId === "string" ? body.customerId : "";
  const requestedPassword = typeof body.password === "string" ? body.password : "";
  if (requestedPassword && (requestedPassword.length < 10 || requestedPassword.length > 72)) {
    return NextResponse.json({ error: "Customer passwords must be between 10 and 72 characters." }, { status: 400 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) {
    return NextResponse.json({ error: "Choose a valid customer." }, { status: 400 });
  }

  const { data: customer } = await context.admin.from("customers")
    .select("id,name,email,status").eq("id", customerId)
    .eq("organization_id", context.organizationId).maybeSingle();
  if (!customer || customer.status === "prospect" || !customer.email) {
    return NextResponse.json({ error: "This customer needs a valid contact email before a login can be created." }, { status: 400 });
  }

  const { data: existing } = await context.admin.from("customer_portal_accounts")
    .select("id,user_id,active").eq("organization_id", context.organizationId)
    .eq("customer_id", customerId).maybeSingle();

  if (body.action === "create") {
    if (existing) return NextResponse.json({ error: existing.active ? "This customer already has an active login. Use Reset password instead." : "This customer already has a disabled login. Use Reset password to reactivate it." }, { status: 409 });
    const password = requestedPassword || temporaryPassword();
    const email = customer.email.trim().toLowerCase();
    const { data: created, error: authError } = await context.admin.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { customer_portal: true, business_name: customer.name },
    });
    if (authError || !created.user) {
      return NextResponse.json({ error: authError?.message || "Could not create the customer login." }, { status: 400 });
    }

    const save = await context.admin.from("customer_portal_accounts").insert({
      organization_id: context.organizationId, customer_id: customerId,
      user_id: created.user.id, email, active: true, password_set: true,
    });
    if (save.error) {
      await context.admin.auth.admin.deleteUser(created.user.id);
      return NextResponse.json({ error: "The login was created but could not be linked to the customer. No portal access was saved." }, { status: 500 });
    }
    await context.admin.from("activity_logs").insert({
      organization_id: context.organizationId, actor_user_id: context.user.id,
      action: "customer_portal.login_created", entity_type: "customer", entity_id: customerId,
      details: { business_name: customer.name, email },
    });
    return NextResponse.json({ ok: true, email, password, action: "created" });
  }

  if (!existing) return NextResponse.json({ error: "No customer login exists yet. Create one first." }, { status: 404 });

  if (body.action === "reset") {
    const password = requestedPassword || temporaryPassword();
    const { error } = await context.admin.auth.admin.updateUserById(existing.user_id, { password, email: customer.email.trim().toLowerCase(), email_confirm: true, ban_duration: "none" });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await context.admin.from("customer_portal_accounts")
      .update({ active: true, password_set: true, updated_at: new Date().toISOString() }).eq("id", existing.id);
    return NextResponse.json({ ok: true, email: customer.email, password, action: "reset" });
  }

  if (body.action === "disable") {
    const { error } = await context.admin.from("customer_portal_accounts")
      .update({ active: false, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await context.admin.auth.admin.updateUserById(existing.user_id, { ban_duration: "876000h" });
    return NextResponse.json({ ok: true, action: "disabled" });
  }

  if (body.action === "enable") {
    const { error } = await context.admin.from("customer_portal_accounts")
      .update({ active: true, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await context.admin.auth.admin.updateUserById(existing.user_id, { ban_duration: "none" });
    return NextResponse.json({ ok: true, action: "enabled" });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
