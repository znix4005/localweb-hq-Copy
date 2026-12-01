"use client";

import { useState } from "react";

export default function CustomerPortalAccess({customerId,email}:{customerId:string;email:string}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  async function invite() {
    setBusy(true);setMessage("");setError("");
    try {
      const response=await fetch("/api/customer-portal/invite",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({customerId})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Unable to invite customer.");
      setMessage(data.alreadyInvited?"Portal access is already active.":"Invitation sent to "+data.email+".");
    } catch(e) {setError(e instanceof Error?e.message:"Unable to send invitation.");}
    finally {setBusy(false);}
  }
  return <div className="mt-3 min-w-[190px]">
    <button type="button" disabled={busy||!email} onClick={()=>void invite()} className="rounded-md border border-[#25b99b]/30 px-3 py-2 text-[10px] text-[#7ce2c9] hover:bg-[#25b99b]/10 disabled:opacity-40">{busy?"Sending invite…":"Invite to Customer Portal"}</button>
    {message&&<p className="mt-2 max-w-[220px] text-[10px] text-[#7ce2c9]">{message}</p>}
    {error&&<p className="mt-2 max-w-[220px] text-[10px] text-red-300">{error}</p>}
    {!email&&<p className="mt-1 text-[9px] text-slate-500">Add a contact email first.</p>}
  </div>;
}
