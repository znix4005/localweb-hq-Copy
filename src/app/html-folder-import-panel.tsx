"use client";
import { Fragment, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

type Target={id:string;name:string;status:string};
type Page={id:string;customer_id:string;page_path:string;storage_path:string;version:number;is_current:boolean};
type Row={id:string;file:File;path:string;name:string;status:"Matched"|"Possible matches"|"No match";candidates:Target[];targetId:string;createProspect:boolean;selected:boolean;pagePath:string;versionMode:"replace"|"new";warning:string};
const MAX_FILES=500,MAX_TOTAL=25*1024*1024,MAX_FILE=5*1024*1024;
const generic=new Set(["index","home","about","contact","pages","assets","css","js","images","img","static","public","dist","build","fonts","media"]);
const norm=(s:string)=>s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\b(llc|incorporated|inc|company|co|junk removal|services)\b/g," ").replace(/\s+/g," ").trim();
function score(a:string,b:string){if(!a||!b)return 0;if(a===b)return 1;const grams=(s:string)=>{const m=new Map<string,number>(),v=" "+s+" ";for(let i=0;i<v.length-1;i++){const g=v.slice(i,i+2);m.set(g,(m.get(g)||0)+1);}return m;};const x=grams(a),y=grams(b);let n=0;x.forEach((v,k)=>n+=Math.min(v,y.get(k)||0));return 2*n/(Array.from(x.values()).reduce((a,b)=>a+b,0)+Array.from(y.values()).reduce((a,b)=>a+b,0));}
const base=(s:string)=>s.replace(/\.(html?|HTML?)$/i,"");
const clean=(s:string)=>s.replace(/[_-]+/g," ").trim();
function clues(html:string){const d=new DOMParser().parseFromString(html,"text/html");return {title:d.querySelector("title")?.textContent?.trim()||"",h1:d.querySelector("h1")?.textContent?.trim()||""};}
function detect(path:string,c:{title:string;h1:string}){const p=path.split("/").filter(Boolean),parent=p.length>=2?p[0]:"";if(parent&&!generic.has(norm(parent)))return clean(parent);const f=clean(base(p[p.length-1]||""));if(f&&!generic.has(norm(f)))return f;if(c.title&&!generic.has(norm(c.title)))return c.title;if(c.h1&&!generic.has(norm(c.h1)))return c.h1;return "";}
const safe=(s:string)=>s.replace(/[\\/:*?"<>|]/g,"-").replace(/\s+/g," ").slice(0,180)||"page.html";

export default function HtmlFolderImportPanel({targets,canManage}:{targets:Target[];canManage:boolean}){
 const [rows,setRows]=useState<Row[]>([]),[skipped,setSkipped]=useState<string[]>([]),[error,setError]=useState(""),[message,setMessage]=useState(""),[source,setSource]=useState(""),[busy,setBusy]=useState(false),[pages,setPages]=useState<Page[]>([]);
 const folderRef=useRef<HTMLInputElement>(null),zipRef=useRef<HTMLInputElement>(null),db=createClient(),router=useRouter();
 const selected=rows.filter(r=>r.selected&&(r.targetId||r.createProspect)&&r.name.trim());
 const counts=useMemo(()=>({selected:selected.length,possible:rows.filter(r=>r.status==="Possible matches").length,unmatched:rows.filter(r=>r.status==="No match").length}),[rows,selected.length]);
 const groupedRows=Array.from(rows.reduce((map,row)=>{const key=row.targetId||norm(row.name)||row.id;const group=map.get(key)||[];group.push(row);map.set(key,group);return map;},new Map<string,Row[]>()).entries());
 async function inspect(items:{file:File;path:string}[],label:string){
  setRows([]);setSkipped([]);setError("");setMessage("");setSource(label);
  try{
   if(items.length>MAX_FILES)throw new Error("The upload contains "+items.length+" files. The limit is 500.");
   const total=items.reduce((n,x)=>n+x.file.size,0);if(total>MAX_TOTAL)throw new Error("The selected files total "+(total/1048576).toFixed(1)+" MB. The limit is 25 MB.");
   const skip=items.filter(x=>!/\.(html?|HTML?)$/i.test(x.path)).map(x=>x.path),html=items.filter(x=>/\.(html?|HTML?)$/i.test(x.path));
   for(const x of html)if(x.file.size>MAX_FILE)throw new Error(x.path+" exceeds the 5 MB per-file limit.");
   if(!html.length)throw new Error("No .html or .htm files were found.");
   const {data:pg,error:pe}=await db.from("website_html_pages").select("id,customer_id,page_path,storage_path,version,is_current").eq("is_current",true);
   if(pe)throw new Error("Could not check existing pages: "+pe.message);setPages((pg||[]) as Page[]);
   const staged:Row[]=[];
   for(const x of html){const c=clues(await x.file.text()),name=detect(x.path,c),n=norm(name);
    const ranked=targets.map(t=>({t,s:score(n,norm(t.name))})).filter(v=>v.s>=0.68).sort((a,b)=>b.s-a.s);
    const exact=ranked.find(v=>norm(v.t.name)===n),candidates=ranked.slice(0,3).map(v=>v.t);
    staged.push({id:crypto.randomUUID(),file:x.file,path:x.path,name,status:exact?"Matched":candidates.length?"Possible matches":"No match",candidates,targetId:exact?.t.id||"",createProspect:false,selected:!!exact,pagePath:(x.path.split("/").length>1?x.path.split("/").slice(1).join("/"):x.path.split("/").pop())||x.file.name,versionMode:"new",warning:""});
   }
   const variants=new Map<string,Set<string>>();staged.forEach(r=>{const k=norm(r.name);if(k){if(!variants.has(k))variants.set(k,new Set());variants.get(k)!.add(r.name);}});
   staged.forEach(r=>{const v=variants.get(norm(r.name));if(v&&v.size>1)r.warning="Near-duplicate spellings in this upload: "+Array.from(v).join(" / ");else{const close=staged.find(other=>other.id!==r.id&&norm(other.name)!==norm(r.name)&&score(norm(other.name),norm(r.name))>=0.82);if(close)r.warning="Possible spelling duplicate: "+close.name;}});
   setRows(staged);setSkipped(skip);
  }catch(e){setError(e instanceof Error?e.message:"Unable to inspect files.");}
 }
 async function folder(files:FileList|null){if(!files?.length)return;const all=Array.from(files).map(f=>({file:f,raw:(f as File&{webkitRelativePath?:string}).webkitRelativePath||f.name}));const parts=all.map(x=>x.raw.split("/").filter(Boolean));const nested=parts.some(p=>p.length>=3);const childDirs=parts.filter(p=>p.length>=3).map(p=>norm(p[1]||""));const nestedLooksLikeBusiness=childDirs.some(d=>!generic.has(d));const htmlParts=parts.filter(p=>/\.html?$/i.test(p[p.length-1]||""));const namedFiles=htmlParts.some(p=>!generic.has(norm(base(p[p.length-1]||""))));const stripRoot=nestedLooksLikeBusiness||namedFiles;await inspect(all.map(x=>({file:x.file,path:stripRoot&&x.raw.includes("/")?x.raw.split("/").slice(1).join("/"):x.raw})),"Selected folder");}
 async function zip(file?:File){if(!file)return;try{if(file.size>MAX_TOTAL)throw new Error("ZIP archive exceeds 25 MB.");const z=await JSZip.loadAsync(file,{checkCRC32:true}),entries=Object.values(z.files).filter(e=>!e.dir);if(entries.length>MAX_FILES)throw new Error("ZIP contains more than 500 files.");let total=0;const items:{file:File;path:string}[]=[];const firstParts=entries.map(e=>e.name.split("/").filter(Boolean));const rootName=firstParts[0]?.[0]||"";const archiveBase=norm(base(file.name));const commonRoot=firstParts.length>0&&firstParts.every(p=>p.length>1&&p[0]===rootName)&&((firstParts.some(p=>p.length>=3)&&firstParts.some(p=>!generic.has(norm(p[1]||""))) )||(norm(rootName)===archiveBase&&firstParts.every(p=>!generic.has(norm(base(p[p.length-1]||"")))))||["dist","build","public","website","websites","site","export","html","businesses","prospects"].includes(norm(rootName)))?rootName:"";for(const e of entries){const bytes=await e.async("uint8array");total+=bytes.byteLength;if(total>MAX_TOTAL)throw new Error("Uncompressed ZIP contents exceed 25 MB.");const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer;const f=new File([buffer],e.name.split("/").pop()||"file",{type:/\.html?$/i.test(e.name)?"text/html":"application/octet-stream"});items.push({file:f,path:commonRoot&&e.name.startsWith(commonRoot+"/")?e.name.slice(commonRoot.length+1):e.name});}await inspect(items,file.name);}catch(e){setError(e instanceof Error?e.message:"Unable to read ZIP.");}}
 function patch(id:string,p:Partial<Row>){setRows(old=>old.map(r=>r.id===id?{...r,...p}:r));}
 async function save(){
  if(!canManage||!selected.length||busy)return;setBusy(true);setError("");setMessage("");let ok=0,created=0;const failures:string[]=[],succeeded:string[]=[],createdBusinessIds=new Map<string,string>();
  try{
   const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("Session expired. Sign in again.");
   const {data:m,error:me}=await db.from("organization_memberships").select("organization_id,role").eq("user_id",user.id).limit(1).maybeSingle();
   if(me||!m||!["owner","admin"].includes(m.role))throw new Error("Only owners and admins can import HTML websites.");
   for(const r of selected){let cid=r.targetId;try{
    if(r.createProspect){const key=norm(r.name);const existingCreated=createdBusinessIds.get(key);if(existingCreated){cid=existingCreated;}else{const {data:p,error:e}=await db.from("customers").insert({organization_id:m.organization_id,name:r.name.trim(),status:"active",notes:"Created from HTML folder import",created_by:user.id}).select("id").single();if(e||!p)throw new Error("Business creation failed: "+(e?.message||"No record returned"));cid=p.id;createdBusinessIds.set(key,cid);created++;}}
    if(!cid)throw new Error("Select an existing business or explicitly approve creating a new business.");
    const {data:old,error:oe}=await db.from("website_html_pages").select("id,version").eq("organization_id",m.organization_id).eq("customer_id",cid).eq("page_path",r.pagePath).eq("is_current",true).maybeSingle();if(oe)throw new Error("Existing page lookup failed: "+oe.message);
    const version=old?(r.versionMode==="new"?old.version+1:old.version):1,path=m.organization_id+"/"+cid+"/"+crypto.randomUUID()+"/"+safe(r.pagePath);
    const {error:up}=await db.storage.from("website-html").upload(path,r.file,{contentType:"text/html",upsert:false});if(up)throw new Error("HTML upload failed: "+up.message);
    if(old){const {error:u}=await db.from("website_html_pages").update({is_current:false}).eq("id",old.id).eq("organization_id",m.organization_id);if(u){await db.storage.from("website-html").remove([path]);throw new Error("Could not update previous page: "+u.message);}}
    const {error:ins}=await db.from("website_html_pages").insert({organization_id:m.organization_id,customer_id:cid,file_name:r.file.name,page_path:r.pagePath,storage_path:path,version,is_current:true,created_by:user.id});
    if(ins){await db.storage.from("website-html").remove([path]);throw new Error("Website entry save failed: "+ins.message);}ok++;succeeded.push(r.id);
   }catch(e){failures.push(r.path+": "+(e instanceof Error?e.message:"Unknown error"));}}
   setMessage("Imported "+ok+" HTML page(s). Created "+created+" business(es). "+failures.length+" file(s) failed.");
   if(failures.length)setError(failures.join("\n"));if(ok){setRows(old=>old.filter(r=>!succeeded.includes(r.id)));router.refresh();}
  }catch(e){setError(e instanceof Error?e.message:"Import failed.");}finally{setBusy(false);}
 }
 return <section className="space-y-5 rounded-xl border border-[#25b99b]/20 bg-[#191f28] p-5">
  <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#25b99b]">Website import</p><h3 className="mt-1 text-lg font-semibold">HTML Folder Import</h3><p className="mt-1 text-xs text-slate-400">Select a folder or ZIP. Nothing is saved until you choose Import selected.</p></div><button onClick={()=>{setRows([]);setSkipped([]);setError("");setMessage("");if(folderRef.current)folderRef.current.value="";if(zipRef.current)zipRef.current.value="";}} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Clear</button></div>
  {!canManage?<p className="text-xs text-amber-200">Only owners and admins can import website files.</p>:<>
   <div className="grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>folderRef.current?.click()} className="rounded-lg border border-dashed border-white/20 bg-[#10151c] p-5 text-left"><b className="text-sm">Choose folder</b><span className="mt-1 block text-[10px] text-slate-500">Includes subfolders</span></button><button type="button" onClick={()=>zipRef.current?.click()} className="rounded-lg border border-dashed border-white/20 bg-[#10151c] p-5 text-left"><b className="text-sm">Choose .zip file</b><span className="mt-1 block text-[10px] text-slate-500">Reads nested files</span></button>
    <input ref={folderRef} type="file" multiple {...({webkitdirectory:""} as React.InputHTMLAttributes<HTMLInputElement> & {webkitdirectory?:string})} className="hidden" onChange={e=>folder(e.target.files)}/><input ref={zipRef} type="file" accept=".zip,application/zip" className="hidden" onChange={e=>zip(e.target.files?.[0])}/></div>
   <p className="text-[10px] text-slate-500">Limits: 500 files · 25 MB total · 5 MB per HTML file. Other file types are skipped.</p>
   {source&&<p className="text-xs text-slate-400">Source: {source}</p>}
   {rows.length>0&&<>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["HTML files",rows.length],["Selected",counts.selected],["Possible matches",counts.possible],["No match",counts.unmatched]].map(([k,v])=><div key={String(k)} className="rounded-lg bg-[#10151c] p-3"><p className="text-[10px] text-slate-500">{k}</p><p className="mt-1 text-lg font-semibold">{v}</p></div>)}</div>
    <div className="overflow-x-auto rounded-lg border border-white/[0.07]"><table className="w-full min-w-[1000px] text-left text-xs"><thead className="bg-[#202833] text-[9px] uppercase text-slate-400"><tr>{["Import","File","Detected name (editable)","Match","Target / action","Existing page"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{groupedRows.map(([groupKey,group])=><Fragment key={groupKey}><tr className="border-t border-white/[0.08] bg-[#151c25]"><td colSpan={6} className="px-3 py-2 text-[10px] font-semibold text-[#7ce2c9]">{targets.find(t=>t.id===group[0].targetId)?.name||group[0].name||"Unidentified files"} · {group.length} page(s)</td></tr>{group.map(r=>{const current=pages.find(p=>p.customer_id===r.targetId&&p.page_path===r.pagePath);return <tr key={r.id} className="border-t border-white/[0.06] align-top">
     <td className="p-3"><input type="checkbox" checked={r.selected} onChange={e=>patch(r.id,{selected:e.target.checked})}/></td><td className="max-w-[210px] p-3"><p className="break-all">{r.path}</p><p className="mt-1 text-[10px] text-slate-500">{(r.file.size/1024).toFixed(1)} KB {r.file.name.toLowerCase()==="index.html"?"· Main page":"· Extra page"}</p></td>
     <td className="p-3"><input value={r.name} onChange={e=>patch(r.id,{name:e.target.value})} className="w-48 rounded border border-white/10 bg-[#10151c] px-2 py-2"/>{r.warning&&<p className="mt-2 max-w-[220px] text-[10px] text-amber-300">{r.warning}</p>}</td>
     <td className="p-3"><span className={r.status==="Matched"?"text-[#7ce2c9]":r.status==="Possible matches"?"text-amber-300":"text-slate-400"}>{r.status}</span>{r.candidates.length>0&&<p className="mt-1 max-w-[170px] text-[10px] text-slate-500">{r.candidates.map(c=>c.name).join(" · ")}</p>}</td>
     <td className="p-3"><select value={r.targetId} onChange={e=>patch(r.id,{targetId:e.target.value,createProspect:false,selected:!!e.target.value})} className="mb-2 w-56 rounded border border-white/10 bg-[#10151c] px-2 py-2"><option value="">Choose business or prospect…</option>{r.candidates.length>0&&<optgroup label="Suggested matches">{r.candidates.map(t=><option key={t.id} value={t.id}>{t.name} ({t.status})</option>)}</optgroup>}<optgroup label="All businesses and prospects">{targets.map(t=><option key={t.id} value={t.id}>{t.name} ({t.status})</option>)}</optgroup></select>{r.status==="No match"&&<label className="flex max-w-[230px] items-center gap-2 text-[10px]"><input type="checkbox" checked={r.createProspect} onChange={e=>patch(r.id,{createProspect:e.target.checked,targetId:"",selected:e.target.checked})}/>Create new business “{r.name}”</label>}</td>
     <td className="p-3">{current?<><p className="text-amber-300">Page exists (v{current.version})</p><select value={r.versionMode} onChange={e=>patch(r.id,{versionMode:e.target.value as "replace"|"new"})} className="mt-2 rounded border border-white/10 bg-[#10151c] px-2 py-2"><option value="replace">Replace current page</option><option value="new">Save as new version</option></select></>:<span className="text-slate-500">New page</span>}</td>
    </tr>;})}</Fragment>)}</tbody></table></div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#10151c] p-4"><p className="text-xs text-slate-400">{counts.selected} selected · {skipped.length} skipped · {rows.length-counts.selected} unchecked</p><button disabled={!counts.selected||busy} onClick={save} className="rounded-lg bg-[#25b99b] px-5 py-3 text-xs font-semibold text-[#07130f] disabled:opacity-40">{busy?"Importing…":"Import selected ("+counts.selected+")"}</button></div>
   </>}
   {skipped.length>0&&<details className="rounded-lg border border-white/[0.07] p-3"><summary className="cursor-pointer text-xs">Skipped files ({skipped.length})</summary><ul className="mt-2 max-h-40 space-y-1 overflow-auto text-[10px] text-slate-500">{skipped.map((s,i)=><li key={i} className="break-all">{s}</li>)}</ul></details>}
  </>}
  {error&&<pre role="alert" className="whitespace-pre-wrap rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">{error}</pre>}{message&&<p role="status" className="rounded-lg border border-[#25b99b]/20 bg-[#25b99b]/10 p-3 text-xs text-[#7ce2c9]">{message}</p>}
 </section>;
}