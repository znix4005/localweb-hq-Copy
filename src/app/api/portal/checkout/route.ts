import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });

  const admin = createAdminClient();
  let body: { serviceId?: unknown; customerId?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const serviceId = typeof body.serviceId === "string" ? body.serviceId : "";
  const customerId = typeof body.customerId === "string" ? body.customerId : "";
  if (!/^[0-9a-f-]{36}$/i.test(customerId)) return NextResponse.json({ error: "Choose a business first." }, { status: 400 });
  const { data: portal } = await admin.from("customer_portal_accounts")
    .select("organization_id,customer_id,email,active").eq("user_id", user.id)
    .eq("customer_id", customerId).eq("active", true).maybeSingle();
  if (!portal?.active) return NextResponse.json({ error: "You do not have access to this business." }, { status: 403 });
  if (!/^[0-9a-f-]{36}$/i.test(serviceId)) return NextResponse.json({ error: "Invalid website service." }, { status: 400 });

  const { data: service } = await admin.from("website_service_records")
    .select("id,organization_id,customer_id,domain,price")
    .eq("id", serviceId).eq("organization_id", portal.organization_id)
    .eq("customer_id", portal.customer_id).maybeSingle();
  if (!service || service.price == null || Number(service.price) <= 0) {
    return NextResponse.json({ error: "No payable balance was found for this website service." }, { status: 404 });
  }

  const { data: payments } = await admin.from("stripe_payments")
    .select("amount_total,amount_refunded,status").eq("website_service_id", service.id);
  const paidCents = (payments || []).filter(p => ["paid","partially_refunded","refunded"].includes(p.status))
    .reduce((sum,p) => sum + Number(p.amount_total || 0) - Number(p.amount_refunded || 0), 0);
  const totalCents = Math.round(Number(service.price) * 100);
  const dueCents = Math.max(0, totalCents - paidCents);
  if (dueCents <= 0) return NextResponse.json({ error: "This website service is already paid in full." }, { status: 409 });

  try {
    const stripe = await getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: portal.email,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "usd", unit_amount: dueCents,
          product_data: {
            name: "Website project balance",
            description: service.domain ? "Remaining balance for " + service.domain : "Remaining website project balance",
          },
        },
      }],
      metadata: {
        organization_id: portal.organization_id,
        customer_id: portal.customer_id,
        website_service_id: service.id,
        payment_type: paidCents > 0 ? "website_balance" : "website",
        payment_stage: paidCents > 0 ? "balance" : "full_payment",
        customer_portal: "true",
      },
      success_url: (process.env.NEXT_PUBLIC_SITE_URL || "https://localweb-hq.vercel.app") + "/portal?business=" + portal.customer_id + "&payment=success",
      cancel_url: (process.env.NEXT_PUBLIC_SITE_URL || "https://localweb-hq.vercel.app") + "/portal?business=" + portal.customer_id + "&payment=cancelled",
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("CUSTOMER_PORTAL_CHECKOUT_FAILED", error);
    return NextResponse.json({ error: "Unable to start secure checkout. Please contact us." }, { status: 500 });
  }
}
