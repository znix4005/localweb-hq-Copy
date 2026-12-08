import "server-only";

import Stripe from "stripe";
import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

type StripeConfiguration = { secretKey: string; webhookSecret: string; mode: "test" | "live" };

function encryptionKey() {
  const source = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!source) throw new Error("Supabase service role key is required to decrypt Stripe settings.");
  return createHash("sha256").update("LocalWeb HQ Stripe settings:" + source).digest();
}

function encrypt(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}

function decrypt(value: string) {
  const [ivText, tagText, dataText] = value.split(".");
  if (!ivText || !tagText || !dataText) throw new Error("Stored Stripe credentials could not be read.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
}

export function encryptStripeSecret(value: string) { return encrypt(value); }

export async function getStripeConfiguration(): Promise<StripeConfiguration | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("stripe_settings").select("secret_key_encrypted,webhook_secret_encrypted,mode").eq("id", "primary").maybeSingle();
  if (error) throw new Error("Unable to load Stripe settings.");
  if (data) return {
    secretKey: decrypt(data.secret_key_encrypted),
    webhookSecret: decrypt(data.webhook_secret_encrypted),
    mode: data.mode,
  };
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secretKey || !webhookSecret) return null;
  return { secretKey, webhookSecret, mode: secretKey.startsWith("sk_live_") ? "live" : "test" };
}

export async function getStripe() {
  const configuration = await getStripeConfiguration();
  if (!configuration) throw new Error("Stripe is not connected. Open Settings to add your Stripe keys.");
  return new Stripe(configuration.secretKey);
}

export async function getStripeWebhookSecret() {
  return (await getStripeConfiguration())?.webhookSecret || null;
}

export async function hasStripeConfiguration() {
  return Boolean(await getStripeConfiguration());
}
