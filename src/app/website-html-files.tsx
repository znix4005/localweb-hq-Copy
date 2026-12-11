"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type HtmlPage={id:string;customer_id:string;file_name:string;page_path:string;storage_path:string;version:number;is_current:boolean;created_at:string};
export default function WebsiteHtmlFiles({pages}:{pages:HtmlPage[]}){
 const [expanded,setExpanded]=useState(false),[preview,setPreview]=useState<HtmlPage|null>(null),[urls,setUrls]=useState<Record<string,{view:string;download:string}>>({}),[loading,setLoading]=useState<string|null>(null),[notice,setNotice]=useState("");
 const db=createClient();
 const current=pages.filter(p=>p.is_current).sort((a,b)=>a.page_path.localeCompare(b.page_path));
 async function getUrls(p:HtmlPage){
  if(urls[p.id])return urls[p.id];
  setLoading(p.id);
  const [view,download]=await Promise.all([
   db.storage.from("website-html").createSignedUrl(p.storage_path,60*60*24*7),
   db.storage.from("website-html").createSignedUrl(p.storage_path,60*60*24*7,{download:p.file_name})
  ]);
  setLoading(null);
  if(view.error||download.error){setNotice("Could not create a secure file link: "+(view.error?.message||download.error?.message));return null;}
  const value={view:view.data.signedUrl,download:download.data.signedUrl};
  setUrls(old=>({...old,[p.id]:value}));return value;
 }
 async function share(p:HtmlPage){
  const link=await getUrls(p);if(!link)return;
  try{await navigator.clipboard.writeText(link.view);setNotice("Share link copied. It expires in 7 days.");}
  catch{setNotice("Copy was blocked by your browser. Open Preview and copy the address bar link.");}
 }
 async function show(p:HtmlPage){const link=await getUrls(p);if(link)setPreview(p);}
 async function download(p:HtmlPage){const link=await getUrls(p);if(!link)return;const a=document.createElement("a");a.href=link.download;a.target="_blank";a.rel="noopener noreferrer";a.click();}
 if(!pages.length)return <span className="text-[10px] text-slate-600">No HTML files</span>;
 return <div className="min-w-[180px]">
  <button type="button" onClick={()=>setExpanded(v=>!v)} className="rounded-md border border-[#25b99b]/25 px-3 py-2 text-[10px] text-[#7ce2c9] hover:bg-[#25b99b]/10">{expanded?"Hide":"View"} {current.length} HTML file{current.length===1?"":"s"}</button>
  {expanded&&<div className="mt-2 max-h-64 min-w-[260px] space-y-2 overflow-auto rounded-lg border border-white/10 bg-[#10151c] p-2">{current.map(p=><div key={p.id} className="rounded-md border border-white/[0.06] p-2"><p className="break-all text-[10px] font-medium text-slate-200">{p.page_path}</p><p className="mt-1 text-[9px] text-slate-500">Version {p.version} · {p.file_name}</p><div className="mt-2 flex flex-wrap gap-1"><button type="button" disabled={loading===p.id} onClick={()=>show(p)} className="rounded border border-white/10 px-2 py-1.5 text-[9px] text-slate-200 disabled:opacity-50">Preview</button><button type="button" disabled={loading===p.id} onClick={()=>download(p)} className="rounded border border-white/10 px-2 py-1.5 text-[9px] text-slate-200 disabled:opacity-50">Download</button><button type="button" disabled={loading===p.id} onClick={()=>share(p)} className="rounded border border-[#25b99b]/30 px-2 py-1.5 text-[9px] text-[#7ce2c9] disabled:opacity-50">Copy share link</button></div></div>)}</div>}
  {notice&&<p className="mt-2 max-w-[260px] text-[9px] text-slate-400">{notice}</p>}
  {preview&&urls[preview.id]&&<div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 sm:p-6"><div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#191f28]"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 p-3"><div className="min-w-0"><p className="text-xs font-semibold">HTML Preview</p><p className="truncate text-[10px] text-slate-500">{preview.page_path}</p></div><div className="flex gap-2"><button onClick={()=>share(preview)} className="rounded border border-[#25b99b]/30 px-3 py-2 text-[10px] text-[#7ce2c9]">Copy share link</button><button onClick={()=>download(preview)} className="rounded border border-white/10 px-3 py-2 text-[10px]">Download</button><button onClick={()=>setPreview(null)} className="rounded border border-white/10 px-3 py-2 text-[10px]">Close</button></div></div><iframe title={"Preview "+preview.file_name} src={urls[preview.id].view} sandbox="allow-scripts allow-forms allow-popups" referrerPolicy="no-referrer" className="min-h-0 flex-1 bg-white"/></div></div>}
 </div>;
}