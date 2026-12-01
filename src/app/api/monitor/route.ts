import { NextRequest, NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

function privateAddress(address:string){
 const v=address.toLowerCase();
 if(v.includes(":")){
  if(v==="::1"||v==="::"||v.startsWith("fc")||v.startsWith("fd")||v.startsWith("fe8")||v.startsWith("fe9")||v.startsWith("fea")||v.startsWith("feb"))return true;
  if(v.startsWith("::ffff:"))return privateAddress(v.slice(7));
  return false;
 }
 const p=v.split(".").map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))return true;
 return p[0]===0||p[0]===10||p[0]===127||p[0]>=224||(p[0]===169&&p[1]===254)||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168)||(p[0]===100&&p[1]>=64&&p[1]<=127);
}
async function safePublicUrl(raw:string){
 const url=new URL(/^https?:\/\//i.test(raw)?raw:"https://"+raw);
 if(url.protocol!=="https:"||!url.hostname||url.username||url.password)throw new Error("Monitoring requires a public HTTPS URL.");
 const host=url.hostname.toLowerCase();
 if(host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||isIP(host))throw new Error("Private or local addresses cannot be monitored.");
 const addresses=await lookup(host,{all:true,verbatim:true});
 if(!addresses.length||addresses.some(item=>privateAddress(item.address)))throw new Error("The website hostname does not resolve exclusively to public IP addresses.");
 return url;
}
export async function POST(req:NextRequest){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
 const {data:membership}=await supabase.from("organization_memberships").select("organization_id,role").eq("user_id",user.id).limit(1).maybeSingle();
 if(!membership||!["owner","admin"].includes(membership.role))return NextResponse.json({error:"Owner or admin access required."},{status:403});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const id=typeof body.websiteId==="string"&&/^[0-9a-f-]{36}$/i.test(body.websiteId)?body.websiteId:"";
 if(!id)return NextResponse.json({error:"Choose a valid website."},{status:400});
 const {data:site,error}=await supabase.from("websites").select("id,domain,deployment_url,name").eq("id",id).eq("organization_id",membership.organization_id).maybeSingle();
 if(error||!site)return NextResponse.json({error:"Website not found."},{status:404});
 const raw=site.deployment_url||site.domain;
 if(!raw)return NextResponse.json({error:"Add a public HTTPS domain or deployment URL first."},{status:400});
 const started=Date.now();let statusCode:number|null=null,responseMs:number|null=null,errorText:string|null=null,status:"up"|"down"="down";
 try{
  const target=await safePublicUrl(raw);
  const response=await fetch(target,{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(10000),headers:{"User-Agent":"LocalWebHQ-Monitor/1.0"}});
  statusCode=response.status;responseMs=Date.now()-started;status=response.status<500?"up":"down";
  if(status==="down")errorText="Server returned HTTP "+response.status;
 }catch(e){responseMs=Date.now()-started;errorText=e instanceof Error?e.message:"Connection failed.";}
 const admin=createAdminClient();const checkedAt=new Date().toISOString();
 const {error:historyError}=await admin.from("website_monitor_checks").insert({organization_id:membership.organization_id,website_id:id,url:raw,status,status_code:statusCode,response_ms:responseMs,error:errorText,checked_at:checkedAt});
 const {error:updateError}=await admin.from("websites").update({last_check_at:checkedAt,last_status_code:statusCode,last_response_ms:responseMs,last_error:errorText}).eq("id",id).eq("organization_id",membership.organization_id);
 if(historyError||updateError){console.error("WEBSITE_MONITOR_SAVE_FAILED",historyError||updateError);return NextResponse.json({error:"The check ran but its result could not be saved. Apply the Operations migration."},{status:500});}
 await supabase.from("activity_logs").insert({organization_id:membership.organization_id,actor_user_id:user.id,action:"website.monitor_checked",entity_type:"website",entity_id:id,details:{status,status_code:statusCode,response_ms:responseMs}});
 return NextResponse.json({ok:true,status,statusCode,responseMs,error:errorText,checkedAt});
}
