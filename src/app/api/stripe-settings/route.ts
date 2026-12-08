import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptStripeSecret } from "@/lib/stripe";

async function ownerContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).eq("role", "owner").maybeSingle();
  if (!membership) return { response: NextResponse.json({ error: "Only the workspace owner can change payment settings." }, { status: 403 }) };
  return { user };
}

export async function GET() {
  const context = await ownerContext();
  if ("response" in context) return context.response;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("stripe_settings").select("mode,updated_at").eq("id", "primary").maybeSingle();
    if (error) throw error;
    const configured = Boolean(data) || Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
    return NextResponse.json({ configured, mode: data?.mode || (process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") ? "live" : "test"), updatedAt: data?.updated_at || null });
  } catch {
    return NextResponse.json({ error: "Unable to read Stripe settings." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const context = await ownerContext();
  if ("response" in context) return context.response;
  let body: { secretKey?: unknown; webhookSecret?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Enter both Stripe keys." }, { status: 400 }); }
  const secretKey = typeof body.secretKey === "string" ? body.secretKey.trim() : "";
  const webhookSecret = typeof body.webhookSecret === "string" ? body.webhookSecret.trim() : "";
  if (!/^sk_(test|live)_[A-Za-z0-9]+$/.test(secretKey) || !/^whsec_[A-Za-z0-9]+$/.test(webhookSecret)) {
    return NextResponse.json({ error: "Check the Secret key (sk_test_… or sk_live_…) and webhook signing secret (whsec_…)."}, { status: 400 });
  }
  try {
    const stripe = new Stripe(secretKey);
    await stripe.balance.retrieve();
    const admin = createAdminClient();
    const { error } = await admin.from("stripe_settings").upsert({
      id: "primary", secret_key_encrypted: encryptStripeSecret(secretKey),
      webhook_secret_encrypted: encryptStripeSecret(webhookSecret),
      mode: secretKey.startsWith("sk_live_") ? "live" : "test",
      configured_by: context.user.id, updated_at: new Date().toISOString(),
    }, { onConflict: "id" });
    if (error) throw error;
    return NextResponse.json({ ok: true, configured: true, mode: secretKey.startsWith("sk_live_") ? "live" : "test" });
  } catch (error) {
    console.error("Stripe configuration save failed:", error);
    return NextResponse.json({ error: error instanceof Error && error.message.includes("Invalid API Key") ? "Stripe rejected that secret key. Double-check it in your Stripe Dashboard." : "Stripe could not verify the key or save the settings. Check the key and try again." }, { status: 400 });
  }
}
