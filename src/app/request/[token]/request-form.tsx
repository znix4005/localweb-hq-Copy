"use client";
import { FormEvent,useState } from "react";
const field="w-full rounded-lg border border-white/10 bg-[#0c1219] px-4 py-3 text-sm text-white outline-none focus:border-[#25b99b]";
export default function RequestForm({token}:{token:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[done,setDone]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");const form=e.currentTarget;const values=Object.fromEntries(new FormData(form).entries());try{const response=await fetch("/api/public/change-request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...values,token})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not submit your request.");setDone(true);form.reset();}catch(err){setError(err instanceof Error?err.message:"Could not submit your request.");}finally{setBusy(false);}}
 if(done)return <div className="mt-7 rounded-xl border border-[#25b99b]/20 bg-[#25b99b]/10 p-5"><p className="text-sm font-semibold text-[#7ce2c9]">Your request was submitted.</p><p className="mt-2 text-xs leading-5 text-slate-300">Thank you. The website team will review your request and contact you if they need more information.</p></div>;
 return <form onSubmit={submit} className="mt-7 space-y-4">
 {error&&<p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">{error}</p>}
 <label className="block"><span className="mb-2 block text-xs text-slate-300">Your name *</span><input name="name" required minLength={2} maxLength={120} className={field}/></label>
 <label className="block"><span className="mb-2 block text-xs text-slate-300">Email address *</span><input name="email" required type="email" maxLength={254} className={field}/></label>
 <label className="block"><span className="mb-2 block text-xs text-slate-300">What needs to change? *</span><input name="title" required maxLength={180} placeholder="Example: Update the homepage hours" className={field}/></label>
 <label className="block"><span className="mb-2 block text-xs text-slate-300">Details *</span><textarea name="description" required minLength={5} maxLength={5000} rows={5} placeholder="Describe what you would like changed…" className={field}/></label>
 <label aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">Leave this field empty<input name="websiteUrl" tabIndex={-1} autoComplete="off"/></label>
 <button disabled={busy} className="w-full rounded-lg bg-[#25b99b] px-5 py-3 text-sm font-semibold text-[#07130f] disabled:opacity-50">{busy?"Submitting…":"Submit request"}</button>
 </form>;
}
