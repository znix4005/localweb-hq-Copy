"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function context() {
  const supabase=await createClient();
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user) redirect("/login");
  const {data:membership}=await supabase.from("organization_memberships").select("organization_id,role").eq("user_id",user.id).limit(1).maybeSingle();
  if(!membership) redirect("/onboarding");
  if(!["owner","admin"].includes(membership.role)) redirect("/?tab=Prospects&error=Permission%20denied");
  return {supabase,user,membership};
}
const field=(f:FormData,k:string,max=500)=>String(f.get(k)||"").trim().slice(0,max);
export async function createProspect(f:FormData) {
 const {supabase,user,membership}=await context();
 const name=field(f,"businessName",160), email=field(f,"email",254).toLowerCase(); if(!name || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) redirect("/?tab=Prospects&error=Enter%20a%20valid%20business%20name%20and%20email");
 const {error}=await supabase.from("customers").insert({organization_id:membership.organization_id,name,contact_name:field(f,"contactName",160)||null,email:field(f,"email",254).toLowerCase()||null,phone:field(f,"phone",40)||null,website:field(f,"website",500)||null,address:field(f,"address",500)||null,industry:field(f,"industry",120)||null,lead_source:field(f,"leadSource",120)||null,notes:field(f,"notes",4000)||null,status:"prospect",prospect_stage:"new",created_by:user.id});
 if(error) redirect("/?tab=Prospects&error=Unable%20to%20save%20prospect");
 revalidatePath("/"); redirect("/?tab=Prospects");
}
export async function updateProspect(f:FormData) {
 const {supabase,membership}=await context(); const id=field(f,"prospectId",36);
 if(!/^[0-9a-f-]{36}$/i.test(id)) redirect("/?tab=Prospects");
 const stage=field(f,"stage",30), email=field(f,"email",254).toLowerCase(); if(!["new","contacted","interested","follow_up","not_interested"].includes(stage) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) redirect("/?tab=Prospects&error=Check%20the%20email%20and%20prospect%20stage");
 const follow=field(f,"followUpDate",10);
 const {error}=await supabase.from("customers").update({name:field(f,"businessName",160),contact_name:field(f,"contactName",160)||null,email:field(f,"email",254).toLowerCase()||null,phone:field(f,"phone",40)||null,website:field(f,"website",500)||null,address:field(f,"address",500)||null,industry:field(f,"industry",120)||null,lead_source:field(f,"leadSource",120)||null,prospect_stage:stage,follow_up_date:/^\d{4}-\d{2}-\d{2}$/.test(follow)?follow:null,notes:field(f,"notes",4000)||null}).eq("id",id).eq("organization_id",membership.organization_id).eq("status","prospect");
 if(error) redirect("/?tab=Prospects&error=Unable%20to%20update%20prospect");
 revalidatePath("/"); redirect("/?tab=Prospects");
}
export async function convertProspect(f:FormData) {
 const {supabase,user,membership}=await context(); const id=field(f,"prospectId",36);
 if(!/^[0-9a-f-]{36}$/i.test(id)) redirect("/?tab=Prospects");
 const {data:prospect,error:readError}=await supabase.from("customers").select("id,name").eq("id",id).eq("organization_id",membership.organization_id).eq("status","prospect").maybeSingle();
 if(readError||!prospect) redirect("/?tab=Prospects&error=Prospect%20already%20converted%20or%20not%20found");
 const {error}=await supabase.from("customers").update({status:"active"}).eq("id",id).eq("organization_id",membership.organization_id).eq("status","prospect");
 if(error) redirect("/?tab=Prospects&error=Unable%20to%20convert%20prospect");
 await supabase.from("activity_logs").insert({organization_id:membership.organization_id,actor_user_id:user.id,action:"prospect.converted",entity_type:"customer",entity_id:id,details:{business_name:prospect.name}});
 revalidatePath("/"); redirect("/?tab=Businesses");
}
export async function deleteProspect(f:FormData) {
 const {supabase,user,membership}=await context();
 const id=field(f,"prospectId",36);
 if(!/^[0-9a-f-]{36}$/i.test(id)) redirect("/?tab=Prospects&error=Invalid%20prospect");
 const {data:prospect,error:readError}=await supabase.from("customers").select("id,name").eq("id",id).eq("organization_id",membership.organization_id).eq("status","prospect").maybeSingle();
 if(readError||!prospect) redirect("/?tab=Prospects&error=Prospect%20not%20found");
 const {error}=await supabase.from("customers").delete().eq("id",id).eq("organization_id",membership.organization_id).eq("status","prospect");
 if(error) redirect("/?tab=Prospects&error=Unable%20to%20delete%20prospect");
 await supabase.from("activity_logs").insert({organization_id:membership.organization_id,actor_user_id:user.id,action:"prospect.deleted",entity_type:"customer",entity_id:id,details:{business_name:prospect.name}});
 revalidatePath("/");
 redirect("/?tab=Prospects");
}
