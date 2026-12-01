"use server";

import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, getPinSecret } from "@/lib/supabase/admin";

const scrypt = promisify(scryptCallback);

function identity(name: string) {
  const secret = getPinSecret();
  const normalized = name.trim().toLowerCase();
  const id = createHmac("sha256", secret).update(normalized).digest("hex");
  const password = createHmac("sha256", secret).update("supabase-password:" + normalized).digest("hex");
  return { email: `pin-${id}@users.localwebhq.invalid`, password };
}

async function hashPin(pin: string) {
  const salt = randomBytes(16);
  const derived = (await scrypt(pin, salt, 64)) as Buffer;
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

async function verifyPin(pin: string, stored: string) {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scrypt(pin, salt, expected.length)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function createPinUser(formData: FormData) {
  const displayName = String(formData.get("displayName") || "").trim();
  const pin = String(formData.get("pin") || "");
  if (displayName.length < 2 || displayName.length > 80 || !/^\d{4}$/.test(pin)) {
    redirect("/?tab=Users&error=Enter%20a%20name%20and%20a%204-digit%20PIN");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).eq("role", "owner").maybeSingle();
  if (!membership) redirect("/?error=Only%20the%20workspace%20owner%20can%20manage%20users");

  const admin = createAdminClient();
  const { email, password } = identity(displayName);
  const pin_hash = await hashPin(pin);

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: displayName },
  });
  if (createError || !created.user) {
    console.error("PIN_USER_AUTH_CREATE_FAILED", {
      code: createError?.code,
      status: createError?.status,
      message: createError?.message,
    });
    const reason = createError?.message || "Supabase did not return a user record";
    redirect(`/?tab=Users&error=${encodeURIComponent("Supabase account creation failed: " + reason)}`);
  }

  const { error: membershipError } = await admin.from("organization_memberships").insert({
    organization_id: membership.organization_id, user_id: created.user.id, role: "member",
  });
  const { error: pinError } = await admin.from("managed_pin_users").insert({
    organization_id: membership.organization_id,
    auth_user_id: created.user.id,
    display_name: displayName,
    auth_email: email,
    pin_hash,
    created_by: user.id,
  });

  if (membershipError || pinError) {
    console.error("PIN_USER_DATABASE_SAVE_FAILED", {
      membership: membershipError ? { code: membershipError.code, message: membershipError.message, details: membershipError.details, hint: membershipError.hint } : null,
      pinUser: pinError ? { code: pinError.code, message: pinError.message, details: pinError.details, hint: pinError.hint } : null,
    });
    await admin.auth.admin.deleteUser(created.user.id);
    const reason = membershipError?.message || pinError?.message || "Unknown database error";
    redirect(`/?tab=Users&error=${encodeURIComponent("Could not save the new user: " + reason)}`);
  }
  redirect("/?tab=Users&message=User%20created");
}

export async function pinLogin(formData: FormData) {
  const displayName = String(formData.get("displayName") || "").trim();
  const pin = String(formData.get("pin") || "");
  if (!displayName || !/^\d{4}$/.test(pin)) redirect("/login?error=Enter%20your%20name%20and%204-digit%20PIN");

  const admin = createAdminClient();
  const { email, password } = identity(displayName);
  let { data: account } = await admin.from("managed_pin_users")
    .select("id,auth_user_id,auth_email,display_name,pin_hash,active")
    .eq("auth_email", email).maybeSingle();

  // Recover accounts created before PIN_AUTH_SECRET was configured or after it changed.
  // The display name is only used to locate the record; the existing PIN hash must
  // still verify before the linked Supabase Auth identity is migrated.
  if (!account) {
    const { data: legacyAccount } = await admin.from("managed_pin_users")
      .select("id,auth_user_id,auth_email,display_name,pin_hash,active")
      .eq("display_name", displayName).maybeSingle();
    account = legacyAccount;
  }

  if (!account || !account.active) redirect("/login?error=Name%20or%20PIN%20is%20incorrect");

  const { data: attempts } = await admin.from("pin_login_attempts")
    .select("failed_attempts,locked_until").eq("account_id", account.id).maybeSingle();
  if (attempts?.locked_until && new Date(attempts.locked_until).getTime() > Date.now()) {
    redirect("/login?error=Too%20many%20attempts.%20Try%20again%20later.");
  }

  const valid = await verifyPin(pin, account.pin_hash);
  if (!valid) {
    const failures = (attempts?.failed_attempts || 0) + 1;
    await admin.from("pin_login_attempts").upsert({
      account_id: account.id,
      failed_attempts: failures >= 5 ? 0 : failures,
      locked_until: failures >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "account_id" });
    redirect("/login?error=Name%20or%20PIN%20is%20incorrect");
  }

  // If this account was found by display name, migrate its Supabase Auth
  // identity to the current stable PIN_AUTH_SECRET-derived credentials.
  if (account.auth_email !== email) {
    const { error: authUpdateError } = await admin.auth.admin.updateUserById(
      account.auth_user_id,
      { email, password, email_confirm: true },
    );
    if (authUpdateError) {
      console.error("PIN_IDENTITY_RECOVERY_FAILED", {
        code: authUpdateError.code,
        message: authUpdateError.message,
      });
      redirect("/login?error=Unable%20to%20repair%20PIN%20login.%20Contact%20the%20owner.");
    }

    const { error: accountUpdateError } = await admin.from("managed_pin_users")
      .update({ auth_email: email }).eq("id", account.id);
    if (accountUpdateError) {
      console.error("PIN_ACCOUNT_IDENTITY_UPDATE_FAILED", {
        code: accountUpdateError.code,
        message: accountUpdateError.message,
      });
      redirect("/login?error=PIN%20login%20repair%20needs%20owner%20attention.");
    }
  }

  await admin.from("pin_login_attempts").delete().eq("account_id", account.id);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=Unable%20to%20sign%20in.%20Contact%20the%20owner.");
  await admin.from("managed_pin_users").update({ last_login_at: new Date().toISOString() }).eq("id", account.id);
  redirect("/");
}
