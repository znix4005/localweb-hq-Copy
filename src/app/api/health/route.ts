import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { error: databaseError } = await supabase
    .from("organizations")
    .select("id")
    .limit(1);

  return NextResponse.json({
    application: "online",
    database: databaseError ? "error" : "online",
    checkedAt: new Date().toISOString(),
  });
}
