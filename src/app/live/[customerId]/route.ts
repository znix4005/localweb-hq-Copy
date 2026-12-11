import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ customerId: string }> }
) {
  const { customerId } = await params;
  const admin = createAdminClient();
  const { data: page, error } = await admin
    .from("website_html_pages")
    .select("storage_path")
    .eq("customer_id", customerId)
    .eq("site_type", "live")
    .eq("is_current", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !page) {
    return new NextResponse("This business does not have a live website published yet.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const { data: signed, error: signError } = await admin.storage
    .from("website-html")
    .createSignedUrl(page.storage_path, 60 * 10);

  if (signError || !signed?.signedUrl) {
    return new NextResponse("The live website is temporarily unavailable.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  return NextResponse.redirect(signed.signedUrl, {
    status: 307,
    headers: { "Cache-Control": "no-store" },
  });
}
