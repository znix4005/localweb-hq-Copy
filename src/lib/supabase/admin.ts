import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("PIN user management is not configured. Add SUPABASE_SERVICE_ROLE_KEY to the server environment.");
  }
  return createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function getPinSecret() {
  const secret = process.env.PIN_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("PIN_AUTH_SECRET must be configured as a random secret of at least 32 characters.");
  }
  return secret;
}
