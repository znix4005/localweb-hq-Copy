import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import RequestForm from "./request-form";
export const instant = false;
export default async function PublicRequestPage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 if(!/^[a-f0-9]{48}$/i.test(token))notFound();
 const admin=createAdminClient();
 const {data:site}=await admin.from("websites").select("id,organization_id,name,customer_id").eq("public_request_token",token).maybeSingle();
 if(!site)notFound();
 let customerName="";
 if(site.customer_id){const {data:customer}=await admin.from("customers").select("name").eq("id",site.customer_id).eq("organization_id",site.organization_id).maybeSingle();customerName=customer?.name||"";}
 return <main className="flex min-h-screen items-center justify-center bg-[#080c11] p-4 text-slate-100"><div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#141b24] p-6 shadow-2xl sm:p-9"><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Website support request</p><h1 className="mt-3 text-2xl font-semibold">Request a website change</h1><p className="mt-2 text-sm leading-6 text-slate-400">Send a request for {site.name}{customerName?" · "+customerName:""}. The team will review it and follow up using the contact details you provide.</p><RequestForm token={token}/><p className="mt-6 text-center text-[10px] text-slate-600">Powered by LocalWeb HQ</p></div></main>;
}
