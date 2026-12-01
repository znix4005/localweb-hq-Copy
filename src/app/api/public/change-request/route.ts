import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
export async function POST(req:NextRequest){
 let body:Record<string,unknown>;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const token=typeof body.token==="string"?body.token:"";
 const name=typeof body.name==="string"?body.name.trim().slice(0,120):"";
 const email=typeof body.email==="string"?body.email.trim().toLowerCase().slice(0,254):"";
 const title=typeof body.title==="string"?body.title.trim().slice(0,180):"";
 const description=typeof body.description==="string"?body.description.trim().slice(0,5000):"";
 if(typeof body.websiteUrl==="string"&&body.websiteUrl.trim())return NextResponse.json({ok:true});
 if(!/^[a-f0-9]{48}$/i.test(token)||name.length<2||!/^\S+@\S+\.\S+$/.test(email)||!title||!description)return NextResponse.json({error:"Please complete all required fields with valid information."},{status:400});
 const admin=createAdminClient();
 const {data:site,error:siteError}=await admin.from("websites").select("id,organization_id,customer_id,name").eq("public_request_token",token).maybeSingle();
 if(siteError||!site)return NextResponse.json({error:"This request link is invalid or no longer active."},{status:404});
 const {data:created,error}=await admin.from("change_requests").insert({
  organization_id:site.organization_id,website_id:site.id,customer_id:site.customer_id,
  title,description,requested_by_name:name,requested_by_email:email,priority:"normal",created_by:null,
 }).select("id").single();
 if(error||!created){console.error("PUBLIC_CHANGE_REQUEST_FAILED",error);return NextResponse.json({error:"We could not submit your request. Please try again later."},{status:500});}
 await admin.from("activity_logs").insert({organization_id:site.organization_id,actor_user_id:null,action:"change_request.submitted",entity_type:"change_request",entity_id:created.id,details:{website_name:site.name}});
 return NextResponse.json({ok:true});
}
