import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

async function access() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  const { data: membership, error } = await supabase.from("organization_memberships")
    .select("organization_id,role").eq("user_id", user.id).limit(1).maybeSingle();
  if (error || !membership) return { response: NextResponse.json({ error: "Workspace membership unavailable." }, { status: 403 }) };
  return { supabase, user, membership };
}
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const allowed = (v: unknown, values: string[]) => typeof v === "string" && values.includes(v);
export async function GET() {
  const c = await access(); if ("response" in c) return c.response;
  const org = c.membership.organization_id;
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [tasks, requests, approvals, invoices, projects, websites, customers, managedUsers, monitorChecks, pageViews] = await Promise.all([
    c.supabase.from("project_tasks").select("*").eq("organization_id",org).order("created_at",{ascending:false}),
    c.supabase.from("change_requests").select("*").eq("organization_id",org).order("created_at",{ascending:false}),
    c.supabase.from("approval_requests").select("*").eq("organization_id",org).order("created_at",{ascending:false}),
    c.supabase.from("invoices").select("*").eq("organization_id",org).order("created_at",{ascending:false}),
    c.supabase.from("projects").select("id,name").eq("organization_id",org),
    c.supabase.from("websites").select("id,name,domain,deployment_url,monitor_enabled,last_check_at,last_status_code,last_response_ms,last_error").eq("organization_id",org),
    c.supabase.from("customers").select("id,name").eq("organization_id",org),
    createAdminClient().from("managed_pin_users").select("auth_user_id,display_name").eq("organization_id",org).eq("active",true),
    c.supabase.from("website_monitor_checks").select("id,website_id,status,status_code,response_ms,checked_at,error").eq("organization_id",org).order("checked_at",{ascending:false}).limit(100),
    c.supabase.from("website_page_views").select("id,website_id,page_path,referrer_host,visited_at").eq("organization_id",org).gte("visited_at",since).order("visited_at",{ascending:false}).limit(10000),
  ]);
  const failed = [tasks,requests,approvals,invoices,monitorChecks,pageViews].find(x=>x.error);
  if (failed?.error) return NextResponse.json({migrationRequired:true,error:"Apply 202612020001_operations_suite.sql in Supabase SQL Editor before using Operations."},{status:503});
  return NextResponse.json({tasks:tasks.data||[],requests:requests.data||[],approvals:approvals.data||[],invoices:invoices.data||[],projects:projects.data||[],websites:websites.data||[],customers:customers.data||[],users:[{id:c.user.id,name:String(c.user.user_metadata?.full_name||c.user.email||"Owner")},...(managedUsers.data||[]).map(u=>({id:u.auth_user_id,name:u.display_name}))],monitorChecks:monitorChecks.data||[],pageViews:pageViews.data||[],role:c.membership.role});
}
export async function POST(req: NextRequest) {
  const c = await access(); if ("response" in c) return c.response;
  let b: Record<string,unknown>; try { b=await req.json(); } catch { return NextResponse.json({error:"Invalid request."},{status:400}); }
  const org=c.membership.organization_id, uid=c.user.id, admin=["owner","admin"].includes(c.membership.role);
  const str=(k:string,n:number)=>typeof b[k]==="string"?String(b[k]).trim().slice(0,n):"";
  let error: {message:string}|null=null;
  if (b.action==="task.create") {
    if(!admin) return NextResponse.json({error:"Owner or admin required."},{status:403});
    if(!str("title",180)||!isUuid(b.projectId)) return NextResponse.json({error:"Choose a project and enter a task title."},{status:400});
    let assignedTo:string|null=null;
    if(isUuid(b.assignedTo)){
      const {data:assigned}=await c.supabase.from("organization_memberships").select("user_id").eq("organization_id",org).eq("user_id",b.assignedTo).maybeSingle();
      if(!assigned)return NextResponse.json({error:"The assigned user is not part of this workspace."},{status:400});
      assignedTo=b.assignedTo;
    }
    ({error}=await c.supabase.from("project_tasks").insert({organization_id:org,project_id:b.projectId,title:str("title",180),description:str("description",3000)||null,priority:allowed(b.priority,["low","normal","high","urgent"])?b.priority:"normal",due_date:str("dueDate",10)||null,assigned_to:assignedTo,created_by:uid}));
  } else if(b.action==="task.update") {
    if(!admin||!isUuid(b.id)||!allowed(b.status,["todo","in_progress","blocked","done"])) return NextResponse.json({error:"Invalid task update or permission."},{status:403});
    ({error}=await c.supabase.from("project_tasks").update({status:b.status}).eq("id",b.id).eq("organization_id",org));
  } else if(b.action==="request.create") {
    if(!str("title",180)||!str("description",5000)) return NextResponse.json({error:"Enter a title and description."},{status:400});
    ({error}=await c.supabase.from("change_requests").insert({organization_id:org,title:str("title",180),description:str("description",5000),created_by:uid,website_id:isUuid(b.websiteId)?b.websiteId:null,customer_id:isUuid(b.customerId)?b.customerId:null,priority:allowed(b.priority,["low","normal","high","urgent"])?b.priority:"normal",requested_by_name:str("requestedByName",120)||null,requested_by_email:str("requestedByEmail",254)||null}));
  } else if(b.action==="request.update") {
    if(!admin||!isUuid(b.id)||!allowed(b.status,["new","approved","in_progress","waiting_customer","completed","declined"])) return NextResponse.json({error:"Invalid request update or permission."},{status:403});
    ({error}=await c.supabase.from("change_requests").update({status:b.status,internal_notes:str("internalNotes",4000)||null,reviewed_by:uid,reviewed_at:new Date().toISOString(),completed_at:b.status==="completed"?new Date().toISOString():null}).eq("id",b.id).eq("organization_id",org));
  } else if(b.action==="approval.create") {
    if(!str("title",180)) return NextResponse.json({error:"Enter an approval title."},{status:400});
    ({error}=await c.supabase.from("approval_requests").insert({organization_id:org,request_type:allowed(b.requestType,["ai_file_change","publish","deployment","other"])?b.requestType:"other",title:str("title",180),description:str("description",3000)||null,payload:b.payload&&typeof b.payload==="object"?b.payload:{},requested_by:uid}));
  } else if(b.action==="approval.decide") {
    if(c.membership.role!=="owner"||!isUuid(b.id)||!allowed(b.status,["approved","rejected"])) return NextResponse.json({error:"Only the owner can decide approvals."},{status:403});
    ({error}=await c.supabase.from("approval_requests").update({status:b.status,decided_by:uid,decided_at:new Date().toISOString()}).eq("id",b.id).eq("organization_id",org).eq("status","pending"));
  } else if(b.action==="invoice.create") {
    if(!admin) return NextResponse.json({error:"Owner or admin required."},{status:403});
    const amount=Number(b.amountCents), number=str("invoiceNumber",60);
    if(!number||!Number.isSafeInteger(amount)||amount<0) return NextResponse.json({error:"Enter a unique invoice number and valid amount."},{status:400});
    ({error}=await c.supabase.from("invoices").insert({organization_id:org,invoice_number:number,amount_cents:amount,created_by:uid,customer_id:isUuid(b.customerId)?b.customerId:null,due_date:str("dueDate",10)||null,notes:str("notes",3000)||null}));
  } else if(b.action==="invoice.update") {
    if(!admin||!isUuid(b.id)||!allowed(b.status,["draft","sent","paid","overdue","cancelled"])) return NextResponse.json({error:"Invalid invoice update or permission."},{status:403});
    ({error}=await c.supabase.from("invoices").update({status:b.status}).eq("id",b.id).eq("organization_id",org));
  } else return NextResponse.json({error:"Unknown operation."},{status:400});
  if(error){console.error("OPERATIONS_MUTATION_FAILED",error);return NextResponse.json({error:error.message},{status:400});}
  await c.supabase.from("activity_logs").insert({organization_id:org,actor_user_id:uid,action:"operations."+String(b.action),entity_type:"operations",details:{operation:String(b.action)}});
  return NextResponse.json({ok:true});
}
