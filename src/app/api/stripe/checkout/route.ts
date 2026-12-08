import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const { data: membership } = await supabase.from("organization_memberships")
      .select("organization_id,role").eq("user_id", user.id).limit(1).maybeSingle();
    if (!membership || !["owner", "admin"].includes(membership.role)) {
      return NextResponse.json({ error: "Only workspace owners and admins can create payment links." }, { status: 403 });
    }
    const body = await request.json();
    const serviceId = String(body.serviceId || "");
    const paymentType = String(body.paymentType || "website");
    const amount = Number(body.amount);
    const recurring = body.recurring === true;
    const interval = body.interval === "year" ? "year" : "month";
    const allowed = ["website_deposit", "website_balance", "website", "hosting", "maintenance", "custom"];
    if (!/^[0-9a-f-]{36}$/i.test(serviceId) || !allowed.includes(paymentType) ||
        !Number.isSafeInteger(amount) || amount < 100 || amount > 100000000) {
      return NextResponse.json({ error: "Check the service and payment amount. Minimum payment is $1." }, { status: 400 });
    }
    const { data: service } = await supabase.from("website_service_records")
      .select("id,customer_id,organization_id,price,domain")
      .eq("id", serviceId).eq("organization_id", membership.organization_id).maybeSingle();
    if (!service) return NextResponse.json({ error: "Website service not found." }, { status: 404 });
    const { data: business } = await supabase.from("customers").select("name,email")
      .eq("id", service.customer_id).eq("organization_id", membership.organization_id).maybeSingle();
    const stripe = await getStripe();
    const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://localweb-hq.vercel.app";
    const metadata = {
      organization_id: membership.organization_id,
      customer_id: service.customer_id,
      website_service_id: service.id,
      payment_type: paymentType,
      payment_stage: paymentType,
    };
    const session = await stripe.checkout.sessions.create({
      mode: recurring ? "subscription" : "payment",
      customer_email: business?.email || undefined,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: amount,
          product_data: {
            name: paymentType.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase()),
            description: business?.name ? "Website services for " + business.name : "Website services",
          },
          ...(recurring ? { recurring: { interval } } : {}),
        },
      }],
      metadata,
      ...(recurring ? { subscription_data: { metadata: { ...metadata, product_type: paymentType } } } : {}),
      success_url: origin + "/?tab=Payments&checkout=success",
      cancel_url: origin + "/?tab=Website%20Services&checkout=cancelled",
    });
    await supabase.from("website_service_records").update({
      stripe_checkout_url: session.url, stripe_reference: session.id,
      payment_status: "checkout_sent", updated_at: new Date().toISOString(),
    }).eq("id", service.id).eq("organization_id", membership.organization_id);
    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    console.error("Stripe checkout creation failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create Stripe checkout." }, { status: 500 });
  }
}
