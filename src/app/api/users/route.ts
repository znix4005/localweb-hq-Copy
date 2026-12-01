import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, getPinSecret } from "@/lib/supabase/admin";
const scrypt=promisify(scryptCallback);
async function ownerAccess(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return {response:NextResponse.json({error:"Sign in required."},{status:401})};
 const {data:membership}=await supabase.from("organization_memberships").select("organization_id,role").eq("user_id",user.id).eq("role","owner").maybeSingle();
 if(!membership)return {response:NextResponse.json({error:"Only the workspace owner can manage users."},{status:403})};
 return {user,membership,admin:createAdminClient()};
}
async function hashPin(pin:string){const salt=randomBytes(16);const hash=await scrypt(pin,salt,64) as Buffer;return salt.toString("hex")+":"+hash.toString("hex");}
export async function GET(){
 const c=await ownerAccess();if("response" in c)return c.response;
 const {data,error}=await c.admin.from("managed_pin_users").select("id,display_name,active,created_at,last_login_at").eq("organization_id",c.membership.organization_id).order("created_at",{ascending:true});
 if(error)return NextResponse.json({error:error.message},{status:500});
 return NextResponse.json({users:data||[]});
}
export async function POST(req:NextRequest){
 const c=await ownerAccess();if("response" in c)return c.response;
 let b:Record<string,unknown>;try{b=await req.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400});}
 const id=typeof b.id==="string"&&/^[0-9a-f-]{36}$/i.test(b.id)?b.id:"";
 if(!id)return NextResponse.json({error:"Invalid user."},{status:400});
 const {data:account,error:lookupError}=await c.admin.from("managed_pin_users").select("id,auth_user_id").eq("id",id).eq("organization_id",c.membership.organization_id).maybeSingle();
 if(lookupError||!account)return NextResponse.json({error:"User not found."},{status:404});
 if(b.action==="active"&&typeof b.active==="boolean"){
  const {error}=await c.admin.from("managed_pin_users").update({active:b.active}).eq("id",id).eq("organization_id",c.membership.organization_id);
  if(error)return NextResponse.json({error:error.message},{status:400});
 }else if(b.action==="reset-pin"&&typeof b.pin==="string"&&/^\d{4}$/.test(b.pin)){
  const pin_hash=await hashPin(b.pin);
  const {error}=await c.admin.from("managed_pin_users").update({pin_hash,active:true}).eq("id",id).eq("organization_id",c.membership.organization_id);
  if(error)return NextResponse.json({error:error.message},{status:400});
  await c.admin.from("pin_login_attempts").delete().eq("account_id",id);
 }else if(b.action==="rename"&&typeof b.displayName==="string"){
  const displayName=b.displayName.trim();
  if(displayName.length<2||displayName.length>80)return NextResponse.json({error:"Name must be 2 to 80 characters."},{status:400});
  const secret=getPinSecret(),normalized=displayName.toLowerCase();
  const emailId=createHmac("sha256",secret).update(normalized).digest("hex");
  const password=createHmac("sha256",secret).update("supabase-password:"+normalized).digest("hex");
  const email="pin-"+emailId+"@users.localwebhq.invalid";
  const {data:duplicate}=await c.admin.from("managed_pin_users").select("id").eq("auth_email",email).maybeSingle();
  if(duplicate&&duplicate.id!==id)return NextResponse.json({error:"That user name is already in use."},{status:409});
  const {error:authError}=await c.admin.auth.admin.updateUserById(account.auth_user_id,{email,password,email_confirm:true,user_metadata:{full_name:displayName}});
  if(authError)return NextResponse.json({error:authError.message},{status:400});
  const {error:rowError}=await c.admin.from("managed_pin_users").update({display_name:displayName,auth_email:email}).eq("id",id).eq("organization_id",c.membership.organization_id);
  if(rowError)return NextResponse.json({error:"The login identity changed but the user record did not. Contact support before that user signs in."},{status:500});
 }else if(b.action==="delete"){
  if(account.auth_user_id===c.user.id)return NextResponse.json({error:"You cannot delete the signed-in owner."},{status:400});
  const {error}=await c.admin.auth.admin.deleteUser(account.auth_user_id);
  if(error)return NextResponse.json({error:error.message},{status:400});
 }else return NextResponse.json({error:"Invalid user action."},{status:400});
 return NextResponse.json({ok:true});
}
