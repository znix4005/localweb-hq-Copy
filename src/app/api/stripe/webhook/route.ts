import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getStripe, getStripeWebhookSecret } from "@/lib/stripe";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase server secret is not configured.");
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function idOf(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id || null;
}

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const secret = await getStripeWebhookSecret();
  if (!signature || !secret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 400 });
  let event: Stripe.Event;
  try {
    const stripe = await getStripe();
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  const db = adminClient();
  const { error: seenError } = await db.from("stripe_webhook_events").insert({ id: event.id, event_type: event.type });
  if (seenError?.code === "23505") return NextResponse.json({ received: true, duplicate: true });
  if (seenError) {
    console.error("Unable to record Stripe event:", seenError);
    return NextResponse.json({ error: "Unable to record event." }, { status: 500 });
  }

  try {
    if (event.type.startsWith("checkout.session.")) {
      const session = event.data.object as Stripe.Checkout.Session;
      const meta = session.metadata || {};
      if (meta.organization_id && meta.customer_id) {
        const paid = session.payment_status === "paid" || event.type === "checkout.session.async_payment_succeeded";
        const failed = event.type === "checkout.session.async_payment_failed";
        const status = paid ? "paid" : failed ? "failed" : session.payment_status === "unpaid" ? "unpaid" : "pending";
        const intent = idOf(session.payment_intent as string | Stripe.PaymentIntent | null);
        const { error } = await db.from("stripe_payments").upsert({
          organization_id: meta.organization_id, customer_id: meta.customer_id,
          website_service_id: meta.website_service_id || null,
          stripe_checkout_session_id: session.id, stripe_payment_intent_id: intent,
          stripe_customer_id: idOf(session.customer as string | Stripe.Customer | null),
          payment_type: meta.payment_type || "website", payment_stage: meta.payment_stage || null,
          description: "Stripe Checkout · " + (meta.payment_type || "website"),
          amount_total: session.amount_total || 0, currency: session.currency || "usd",
          status, paid_at: paid ? new Date().toISOString() : null, metadata: meta,
          updated_at: new Date().toISOString(),
        }, { onConflict: "stripe_checkout_session_id" });
        if (error) throw error;

        if (meta.website_service_id) {
          const { data: totals } = await db.from("stripe_payments").select("amount_total,amount_refunded")
            .eq("website_service_id", meta.website_service_id).eq("status", "paid");
          const netPaid = (totals || []).reduce((sum, p) => sum + Number(p.amount_total || 0) - Number(p.amount_refunded || 0), 0);
          const { data: service } = await db.from("website_service_records").select("price")
            .eq("id", meta.website_service_id).maybeSingle();
          const fullyPaid = Number(service?.price || 0) > 0 && netPaid >= Math.round(Number(service?.price) * 100);
          await db.from("website_service_records").update({
            payment_status: fullyPaid ? "paid" : "checkout_sent", updated_at: new Date().toISOString(),
          }).eq("id", meta.website_service_id);
        }
      }
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      const intent = idOf(charge.payment_intent as string | Stripe.PaymentIntent | null);
      if (intent) {
        const { data: payment } = await db.from("stripe_payments").select("id")
          .eq("stripe_payment_intent_id", intent).maybeSingle();
        if (payment) await db.from("stripe_payments").update({
          amount_refunded: charge.amount_refunded,
          status: charge.amount_refunded >= charge.amount ? "refunded" : "partially_refunded",
          refunded_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        }).eq("id", payment.id);
      }
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription as string | Stripe.Subscription | null);
      if (subscriptionId) {
        const { data: sub } = await db.from("billing_subscriptions").select("*")
          .eq("stripe_subscription_id", subscriptionId).maybeSingle();
        if (sub) {
          const { error } = await db.from("stripe_payments").upsert({
            organization_id: sub.organization_id, customer_id: sub.customer_id,
            website_service_id: sub.website_service_id, stripe_invoice_id: invoice.id,
            stripe_payment_intent_id: null,
            stripe_customer_id: idOf(invoice.customer as string | Stripe.Customer | null),
            payment_type: sub.product_type, payment_stage: "subscription",
            description: "Recurring " + sub.product_type,
            amount_total: invoice.amount_paid || invoice.amount_due || 0, currency: invoice.currency || "usd",
            status: event.type === "invoice.paid" ? "paid" : "failed",
            paid_at: event.type === "invoice.paid" ? new Date().toISOString() : null,
            metadata: { stripe_invoice_id: invoice.id },
          }, { onConflict: "stripe_invoice_id" });
          if (error) throw error;
        }
      }
    } else if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const sub = event.data.object as Stripe.Subscription;
      const meta = sub.metadata || {};
      if (meta.organization_id && meta.customer_id) {
        const item = sub.items.data[0];
        const { error } = await db.from("billing_subscriptions").upsert({
          organization_id: meta.organization_id, customer_id: meta.customer_id,
          website_service_id: meta.website_service_id || null,
          stripe_subscription_id: sub.id, stripe_customer_id: idOf(sub.customer as string | Stripe.Customer),
          status: sub.status, product_type: meta.product_type || meta.payment_type || "hosting",
          price_amount: item?.price.unit_amount || null, currency: item?.price.currency || "usd",
          interval: item?.price.recurring?.interval || null,
          current_period_start: item?.current_period_start ? new Date(item.current_period_start * 1000).toISOString() : null,
          current_period_end: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
          cancel_at_period_end: sub.cancel_at_period_end,
          canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
          metadata: meta, updated_at: new Date().toISOString(),
        }, { onConflict: "stripe_subscription_id" });
        if (error) throw error;
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    await db.from("stripe_webhook_events").delete().eq("id", event.id);
    console.error("Stripe webhook processing failed:", error);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
