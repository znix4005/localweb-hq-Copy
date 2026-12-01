import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
const OLLAMA_URL=(process.env.OLLAMA_BASE_URL||"http://127.0.0.1:11434").replace(/\/$/,"");
export async function GET(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in required."},{status:401});
 const {error:dbError}=await supabase.from("organizations").select("id").limit(1);
 let ollama:"online"|"offline"="offline";
 try{const response=await fetch(OLLAMA_URL+"/api/tags",{cache:"no-store",signal:AbortSignal.timeout(2500)});if(response.ok)ollama="online";}catch{/* Local model host may not be reachable from production. */}
 return NextResponse.json({application:"online",database:dbError?"error":"online",ollama,checkedAt:new Date().toISOString()});
}
