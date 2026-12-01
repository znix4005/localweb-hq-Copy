import { NextRequest,NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
export async function POST(req:NextRequest){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
 const {data:membership}=await supabase.from("organization_memberships").select("organization_id,role").eq("user_id",user.id).limit(1).maybeSingle();
 if(!membership||!["owner","admin"].includes(membership.role))return NextResponse.json({error:"Owner or admin access required."},{status:403});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const id=typeof body.websiteId==="string"&&/^[0-9a-f-]{36}$/i.test(body.websiteId)?body.websiteId:"";
 if(!id)return NextResponse.json({error:"Invalid website."},{status:400});
 const admin=createAdminClient();const {data:site,error}=await admin.from("websites").select("tracking_id").eq("id",id).eq("organization_id",membership.organization_id).maybeSingle();
 if(error||!site)return NextResponse.json({error:"Website not found. Apply the Operations migration first."},{status:404});
 const scriptUrl=new URL("/localweb-analytics.js",req.nextUrl.origin).toString();
 const snippet='<script defer src="'+scriptUrl+'" data-site-id="'+site.tracking_id+'"></script>';
 return NextResponse.json({snippet,trackingId:site.tracking_id});
}
