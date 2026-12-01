import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).eq("role", "owner").maybeSingle();
  if (!membership) return NextResponse.json({ error: "Only the workspace owner can invite customer portal users." }, { status: 403 });

  let body: { customerId?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const customerId = typeof body.customerId === "string" ? body.customerId : "";
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) return NextResponse.json({ error: "Choose a valid business." }, { status: 400 });

  const admin = createAdminClient();
  const { data: customer } = await admin.from("customers").select("id,name,email,status")
    .eq("id", customerId).eq("organization_id", membership.organization_id).maybeSingle();
  if (!customer || customer.status === "prospect" || !customer.email) {
    return NextResponse.json({ error: "This business needs a valid contact email before portal access can be invited." }, { status: 400 });
  }

  const { data: existing } = await admin.from("customer_portal_accounts").select("id,active,email")
    .eq("organization_id", membership.organization_id).eq("customer_id", customerId).maybeSingle();
  if (existing?.active) return NextResponse.json({ ok: true, alreadyInvited: true, email: existing.email });
  if (existing && !existing.active) {
    return NextResponse.json({ error: "This portal account is disabled. Reactivate it before sending another invitation." }, { status: 409 });
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://localweb-hq.vercel.app";
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(customer.email, {
    redirectTo: origin + "/auth/callback?next=/portal",
    data: { customer_portal: true, business_name: customer.name },
  });
  if (inviteError || !invited.user) {
    console.error("CUSTOMER_PORTAL_INVITE_FAILED", { code: inviteError?.code, message: inviteError?.message });
    return NextResponse.json({ error: inviteError?.message || "Unable to send invitation. The email may already have a LocalWeb HQ account." }, { status: 400 });
  }

  const { error: saveError } = await admin.from("customer_portal_accounts").insert({
    organization_id: membership.organization_id, customer_id: customerId,
    user_id: invited.user.id, email: customer.email.toLowerCase(), active: true,
  });
  if (saveError) {
    await admin.auth.admin.deleteUser(invited.user.id);
    console.error("CUSTOMER_PORTAL_ACCOUNT_SAVE_FAILED", { code: saveError.code, message: saveError.message });
    return NextResponse.json({ error: "The invitation could not be linked to this business. No portal access was created." }, { status: 500 });
  }
  await admin.from("activity_logs").insert({
    organization_id: membership.organization_id, actor_user_id: user.id,
    action: "customer_portal.invited", entity_type: "customer", entity_id: customerId,
    details: { business_name: customer.name, email: customer.email },
  });
  return NextResponse.json({ ok: true, email: customer.email });
}
