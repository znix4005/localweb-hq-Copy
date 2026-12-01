import { NextRequest,NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
function hostFrom(value:string|null){if(!value)return "";try{return new URL(value.includes("://")?value:"https://"+value).hostname.toLowerCase().replace(/^www\./,"");}catch{return "";}}
export async function POST(req:NextRequest){
 let body:Record<string,unknown>;try{body=JSON.parse(await req.text());}catch{return new NextResponse(null,{status:204});}
 const trackingId=typeof body.trackingId==="string"?body.trackingId:"";
 if(!/^[a-f0-9]{32}$/i.test(trackingId))return new NextResponse(null,{status:204});
 const originHost=hostFrom(req.headers.get("origin"));
 if(!originHost)return new NextResponse(null,{status:204});
 const admin=createAdminClient();
 const {data:site}=await admin.from("websites").select("id,organization_id,domain,deployment_url").eq("tracking_id",trackingId).maybeSingle();
 if(!site)return new NextResponse(null,{status:204});
 const allowedHosts=[hostFrom(site.domain),hostFrom(site.deployment_url)].filter(Boolean);
 if(!allowedHosts.includes(originHost))return new NextResponse(null,{status:204});
 let pagePath=typeof body.path==="string"?body.path:"/";
 try{pagePath=new URL(pagePath,"https://page.invalid").pathname.slice(0,500);}catch{pagePath="/";}
 const referrerHost=typeof body.referrer==="string"?hostFrom(body.referrer).slice(0,253):"";
 const {error}=await admin.from("website_page_views").insert({organization_id:site.organization_id,website_id:site.id,page_path:pagePath,referrer_host:referrerHost||null});
 if(error)console.error("ANALYTICS_EVENT_SAVE_FAILED",error);
 return new NextResponse(null,{status:204});
}
