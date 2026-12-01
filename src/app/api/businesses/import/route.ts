import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Please sign in before importing." }, { status: 401 });

  const { data: membership, error: membershipError } = await supabase.from("organization_memberships")
    .select("organization_id, role").eq("user_id", user.id).limit(1).maybeSingle();
  if (membershipError || !membership) return NextResponse.json({ error: "Workspace membership could not be verified." }, { status: 403 });
  if (!["owner", "admin"].includes(membership.role)) return NextResponse.json({ error: "Only owners and admins can import businesses." }, { status: 403 });

  let body: { rows?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid import request." }, { status: 400 }); }
  if (!Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 500)
    return NextResponse.json({ error: "Choose between 1 and 500 businesses per import." }, { status: 400 });

  const rows = [];
  for (let i = 0; i < body.rows.length; i++) {
    const value = body.rows[i] as Record<string, unknown>;
    const business_name = typeof value?.business_name === "string" ? value.business_name.trim() : "";
    const contact_name = typeof value?.contact_name === "string" ? value.contact_name.trim() : "";
    const email = typeof value?.email === "string" ? value.email.trim().toLowerCase() : "";
    const phone = typeof value?.phone === "string" ? value.phone.trim() : "";
    const notes = typeof value?.notes === "string" ? value.notes.trim() : "";
    const rawStatus = typeof value?.status === "string" ? value.status.trim().toLowerCase() : "";
    const status = rawStatus || "prospect";
    if (!business_name || business_name.length > 160 || contact_name.length > 160 || email.length > 254 ||
        phone.length > 40 || notes.length > 4000 || !["active", "prospect", "inactive"].includes(status) ||
        (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return NextResponse.json({ error: `Row ${i + 2} has invalid information. Check required fields, email, status, and field lengths.` }, { status: 400 });
    }
    rows.push({ organization_id: membership.organization_id, name: business_name, contact_name: contact_name || null,
      email: email || null, phone: phone || null, status, notes: notes || null, created_by: user.id });
  }

  const { data: inserted, error: insertError } = await supabase.from("customers").insert(rows).select("id");
  if (insertError || !inserted) return NextResponse.json({ error: insertError?.message || "Businesses could not be saved." }, { status: 400 });

  await supabase.from("activity_logs").insert({
    organization_id: membership.organization_id, actor_user_id: user.id,
    action: "customers.csv_imported", entity_type: "customer", details: { imported_count: inserted.length },
  });
  return NextResponse.json({ imported: inserted.length });
}
