import { NextRequest, NextResponse } from "next/server";
import { copyFile, mkdir, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const ROOT=path.join(process.cwd(),"src");
const allowed=new Set([".ts",".tsx",".js",".jsx",".json",".css",".md",".html",".sql",".txt",".yml",".yaml",".svg"]);
function resolveSafe(relative:string){
 if(!relative||relative.length>400||path.isAbsolute(relative))throw new Error("Invalid relative source path.");
 const normalized=path.normalize(relative),parts=normalized.split(/[\\/]+/).filter(Boolean);
 if(parts.some(p=>p===".."||p.toLowerCase().startsWith(".env")||p.toLowerCase().includes("secret")||["node_modules",".next",".git",".vercel"].includes(p.toLowerCase())))throw new Error("That path is not permitted.");
 const target=path.resolve(ROOT,normalized),rel=path.relative(ROOT,target);
 if(rel.startsWith("..")||path.isAbsolute(rel))throw new Error("Path escapes the source workspace.");
 if(!allowed.has(path.extname(target).toLowerCase()))throw new Error("That file type cannot be edited.");
 return target;
}
export async function POST(req:NextRequest){
 if(process.env.VERCEL==="1")return NextResponse.json({error:"Applying source changes is only available from your local LocalWeb HQ computer, not the hosted Vercel copy."},{status:409});
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
 const {data:membership}=await supabase.from("organization_memberships").select("organization_id,role").eq("user_id",user.id).limit(1).maybeSingle();
 if(!membership||membership.role!=="owner")return NextResponse.json({error:"Only the workspace owner can apply source changes."},{status:403});
 let body:Record<string,unknown>;try{body=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const id=typeof body.approvalId==="string"&&/^[0-9a-f-]{36}$/i.test(body.approvalId)?body.approvalId:"";
 if(!id)return NextResponse.json({error:"Invalid approval request."},{status:400});
 const {data:approval,error}=await supabase.from("approval_requests").select("id,request_type,status,payload,applied_at").eq("id",id).eq("organization_id",membership.organization_id).maybeSingle();
 if(error||!approval)return NextResponse.json({error:"Approval request not found."},{status:404});
 if(approval.request_type!=="ai_file_change"||approval.status!=="approved"||approval.applied_at)return NextResponse.json({error:"This file change must be approved and not already applied."},{status:409});
 const payload=approval.payload as {path?:unknown;content?:unknown};
 if(typeof payload?.path!=="string"||typeof payload?.content!=="string"||payload.content.length>100000)return NextResponse.json({error:"The approved file payload is invalid or too large."},{status:400});
 try{
  const target=resolveSafe(payload.path);
  const actual=await realpath(target),relative=path.relative(ROOT,actual);
  if(relative.startsWith("..")||path.isAbsolute(relative))throw new Error("The target resolves outside the source workspace.");
  const info=await stat(actual);if(!info.isFile())throw new Error("The target is not a file.");
  const backupDir=path.join(process.cwd(),".localwebhq-backups");await mkdir(backupDir,{recursive:true});
  const backup=path.join(backupDir,Date.now()+"-"+randomUUID()+"-"+path.basename(actual)+".bak");
  await copyFile(actual,backup);
  await writeFile(actual,payload.content,{encoding:"utf8"});
  const {error:saveError}=await supabase.from("approval_requests").update({applied_at:new Date().toISOString(),applied_by:user.id}).eq("id",id).eq("organization_id",membership.organization_id);
  if(saveError)return NextResponse.json({error:"File was changed and backed up, but the approval record could not be updated. Backup: "+path.basename(backup)},{status:500});
  await supabase.from("activity_logs").insert({organization_id:membership.organization_id,actor_user_id:user.id,action:"ai_file_change.applied",entity_type:"approval",entity_id:id,details:{path:payload.path,backup:".localwebhq-backups/"+path.basename(backup)}});
  revalidatePath("/");
  return NextResponse.json({ok:true,path:payload.path,backup:path.basename(backup)});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Could not apply the approved file change."},{status:400});}
}
