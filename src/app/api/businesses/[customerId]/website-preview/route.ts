import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ customerId: string }> }
) {
  const { customerId } = await params;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return new NextResponse("Please sign in to preview this website.", { status: 401 });
  }

  const { data: membership } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id)
    .in("role", ["owner", "admin"]).limit(1).maybeSingle();
  if (!membership) {
    return new NextResponse("You do not have permission to preview website files.", { status: 403 });
  }

  const url = new URL(request.url);
  const fileId = url.searchParams.get("file");
  if (!fileId) return new NextResponse("Missing website file.", { status: 400 });

  const admin = createAdminClient();
  const { data: page, error: pageError } = await admin.from("website_html_pages")
    .select("storage_path,file_name")
    .eq("id", fileId).eq("customer_id", customerId)
    .eq("organization_id", membership.organization_id)
    .eq("is_current", true).eq("site_type", "preview").maybeSingle();

  if (pageError || !page) {
    return new NextResponse("Preview file not found or no longer current.", { status: 404 });
  }

  const { data: file, error: downloadError } = await admin.storage
    .from("website-html").download(page.storage_path);
  if (downloadError || !file) {
    return new NextResponse("Could not read the uploaded HTML file.", { status: 502 });
  }

  const html = await file.text();
  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox allow-scripts allow-forms allow-popups; default-src https: data: blob: 'unsafe-inline' 'unsafe-eval'; img-src https: data: blob:; style-src https: 'unsafe-inline'; font-src https: data:; connect-src https: wss:",
    },
  });
}
