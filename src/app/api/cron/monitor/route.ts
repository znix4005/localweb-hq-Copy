import { NextRequest, NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createAdminClient } from "@/lib/supabase/admin";
function privateAddress(address:string){
 const v=address.toLowerCase();
 if(v.includes(":")){if(v==="::"||v==="::1"||v.startsWith("fc")||v.startsWith("fd")||v.startsWith("fe8")||v.startsWith("fe9")||v.startsWith("fea")||v.startsWith("feb"))return true;if(v.startsWith("::ffff:"))return privateAddress(v.slice(7));return false;}
 const p=v.split(".").map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))return true;
 return p[0]===0||p[0]===10||p[0]===127||p[0]>=224||(p[0]===169&&p[1]===254)||(p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168)||(p[0]===100&&p[1]>=64&&p[1]<=127);
}
async function check(raw:string):Promise<{status:"up"|"down";statusCode:number|null;responseMs:number|null;error:string|null}>{
 const url=new URL(/^https?:\/\//i.test(raw)?raw:"https://"+raw);
 if(url.protocol!=="https:"||!url.hostname||url.username||url.password||isIP(url.hostname)||["localhost"].includes(url.hostname)||url.hostname.endsWith(".local")||url.hostname.endsWith(".internal"))throw new Error("Not a public HTTPS URL.");
 const addresses=await lookup(url.hostname,{all:true,verbatim:true});
 if(!addresses.length||addresses.some(x=>privateAddress(x.address)))throw new Error("Hostname does not resolve exclusively to public IP addresses.");
 const started=Date.now();const response=await fetch(url,{method:"GET",redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(10000),headers:{"User-Agent":"LocalWebHQ-Monitor/1.0"}});
 const status:"up"|"down"=response.status<500?"up":"down";
 return {status,statusCode:response.status,responseMs:Date.now()-started,error:response.status>=500?"Server returned HTTP "+response.status:null};
}
export async function GET(req:NextRequest){
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return NextResponse.json({error:"Unauthorized."},{status:401});
 const admin=createAdminClient();
 const {data:sites,error}=await admin.from("websites").select("id,organization_id,domain,deployment_url").eq("monitor_enabled",true).eq("status","live");
 if(error)return NextResponse.json({error:"Could not load monitored websites."},{status:500});
 let checked=0,up=0,down=0;
 for(const site of sites||[]){
  const raw=site.deployment_url||site.domain;if(!raw)continue;
  let result:{status:"up"|"down";statusCode:number|null;responseMs:number|null;error:string|null};
  try{result=await check(raw);}catch(e){result={status:"down",statusCode:null,responseMs:null,error:e instanceof Error?e.message:"Connection failed."};}
  const checkedAt=new Date().toISOString();
  await admin.from("website_monitor_checks").insert({organization_id:site.organization_id,website_id:site.id,url:raw,...result,checked_at:checkedAt});
  await admin.from("websites").update({last_check_at:checkedAt,last_status_code:result.statusCode,last_response_ms:result.responseMs,last_error:result.error}).eq("id",site.id).eq("organization_id",site.organization_id);
  checked++;if(result.status==="up")up++;else down++;
 }
 return NextResponse.json({ok:true,checked,up,down,checkedAt:new Date().toISOString()});
}
