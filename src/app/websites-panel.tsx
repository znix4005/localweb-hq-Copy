"use client";

import { useMemo, useState } from "react";
import { createWebsite, deleteWebsite, updateWebsite, updateWebsiteStatus } from "@/app/auth/actions";

type Website = {
  id: string;
  name: string;
  domain: string;
  status: string;
  hosting_provider: string;
  repository_url: string;
  deployment_url: string;
  customer_id: string | null;
  monitor_enabled: boolean;
  last_check_at: string | null;
  last_status_code: number | null;
  last_response_ms: number | null;
  last_error: string;
};
type Customer = { id: string; name: string };

const statusStyles: Record<string, string> = {
  draft: "bg-slate-500/10 text-slate-300",
  preview: "bg-amber-500/10 text-amber-300",
  live: "bg-emerald-500/10 text-emerald-300",
  paused: "bg-orange-500/10 text-orange-300",
  archived: "bg-red-500/10 text-red-300",
};

export default function WebsitesPanel({ websites, customers, canManage }: { websites: Website[]; customers: Customer[]; canManage: boolean }) {
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [requestLinks, setRequestLinks] = useState<Record<string,string>>({});
  const [trackingSnippets, setTrackingSnippets] = useState<Record<string,string>>({});
  const [monitorResults, setMonitorResults] = useState<Record<string,{status:string;statusCode:number|null;responseMs:number|null;checkedAt:string;error:string|null}>>({});
  const [monitorBusy, setMonitorBusy] = useState("");
  const [linkBusy, setLinkBusy] = useState("");
  const [linkError, setLinkError] = useState("");
  async function generateRequestLink(websiteId:string){setLinkBusy(websiteId);setLinkError("");try{const response=await fetch("/api/website/request-link",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({websiteId})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not create request link.");setRequestLinks(current=>({...current,[websiteId]:result.url}));}catch(error){setLinkError(error instanceof Error?error.message:"Could not create request link.");}finally{setLinkBusy("");}}
  async function generateTrackingSnippet(websiteId:string){setLinkBusy(websiteId);setLinkError("");try{const response=await fetch("/api/website/tracking",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({websiteId})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not create tracking snippet.");setTrackingSnippets(current=>({...current,[websiteId]:result.snippet}));}catch(error){setLinkError(error instanceof Error?error.message:"Could not create tracking snippet.");}finally{setLinkBusy("");}}
  async function checkWebsite(websiteId:string){setMonitorBusy(websiteId);setLinkError("");try{const response=await fetch("/api/monitor",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({websiteId})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Website check failed.");setMonitorResults(current=>({...current,[websiteId]:result}));}catch(error){setLinkError(error instanceof Error?error.message:"Website check failed.");}finally{setMonitorBusy("");}}
  const filtered = useMemo(() => websites.filter((site) =>
    `${site.name} ${site.domain}`.toLowerCase().includes(search.toLowerCase())
  ), [websites, search]);

  return (
    <div className="p-5 sm:p-8">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Workspace Management</p>
          <h2 className="mt-2 text-2xl font-semibold">Websites</h2>
          <p className="mt-1 text-xs text-slate-500">Track customer websites, domains, hosting, repositories, and deployment links.</p>
        </div>
        {canManage && <button onClick={() => setShowForm(true)} className="rounded-lg bg-[#25b99b] px-4 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af]">+ Add Website</button>}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Total Websites", websites.length],
          ["Live", websites.filter((site) => site.status === "live").length],
          ["In Preview", websites.filter((site) => site.status === "preview").length],
          ["Drafts", websites.filter((site) => site.status === "draft").length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-white/[0.06] bg-[#191f28] p-5">
            <p className="text-[10px] text-slate-500">{label}</p>
            <p className="mt-3 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      {linkError&&<p className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">{linkError}</p>}
      <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#191f28]">
        <div className="border-b border-white/[0.06] p-4">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search websites or domains..." className="w-full rounded-lg border border-white/[0.08] bg-[#111720] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" />
        </div>
        {filtered.length === 0 ? (
          <div className="p-14 text-center">
            <p className="text-sm font-medium">{websites.length ? "No matching websites" : "No websites yet"}</p>
            <p className="mt-2 text-xs text-slate-500">Add a website to start tracking its details and deployment status.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[9px] uppercase tracking-wider text-slate-500">
                <tr><th className="p-4">Website</th><th className="p-4">Domain</th><th className="p-4">Status</th><th className="p-4">Live monitor</th><th className="p-4">Hosting</th><th className="p-4">Links</th>{canManage && <th className="p-4">Actions</th>}</tr>
              </thead>
              <tbody>
                {filtered.map((site) => {
                  const latest = monitorResults[site.id];
                  const monitorStatus = latest?.status || (site.last_error ? "down" : site.last_status_code ? (site.last_status_code < 500 ? "up" : "down") : "unknown");
                  const statusCode = latest?.statusCode ?? site.last_status_code;
                  const responseMs = latest?.responseMs ?? site.last_response_ms;
                  const checkedAt = latest?.checkedAt ?? site.last_check_at;
                  return (
                  <tr key={site.id} className="border-t border-white/[0.06] align-top">
                    <td className="p-4 font-medium text-slate-200">{site.name}</td>
                    <td className="p-4 text-slate-400">{site.domain || "—"}</td>
                    <td className="p-4"><span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold capitalize ${statusStyles[site.status] || statusStyles.draft}`}>{site.status.replace("_", " ")}</span></td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${monitorStatus === "up" ? "bg-[#25b99b]" : monitorStatus === "down" ? "bg-red-400" : "bg-slate-500"}`} />
                        <span className={`text-[10px] font-semibold uppercase ${monitorStatus === "up" ? "text-[#7ce2c9]" : monitorStatus === "down" ? "text-red-300" : "text-slate-400"}`}>{monitorStatus === "up" ? "Online" : monitorStatus === "down" ? "Down" : "Not checked"}</span>
                      </div>
                      <p className="mt-1 text-[9px] text-slate-500">{statusCode ? `HTTP ${statusCode}` : "No response"}{responseMs !== null ? ` · ${responseMs} ms` : ""}</p>
                      <p className="mt-1 text-[9px] text-slate-600">{checkedAt ? new Date(checkedAt).toLocaleString() : "Never checked"}</p>
                      <p className="mt-1 text-[9px] text-slate-600">{site.monitor_enabled ? "Scheduled monitoring enabled" : "Manual checks only"}</p>
                      {latest?.error && <p className="mt-1 max-w-[180px] text-[9px] text-red-300">{latest.error}</p>}
                      {canManage && <button type="button" disabled={monitorBusy === site.id} onClick={() => checkWebsite(site.id)} className="mt-2 rounded-md border border-white/10 px-2 py-1.5 text-[9px] text-[#7ce2c9] disabled:opacity-50">{monitorBusy === site.id ? "Checking…" : "Check now"}</button>}
                    </td>
                    <td className="p-4 text-slate-400">{site.hosting_provider || "—"}</td>
                    <td className="space-y-2 p-4">
                      {site.deployment_url && <a className="block text-[#25b99b] hover:underline" href={site.deployment_url} target="_blank" rel="noreferrer">Open site ↗</a>}
                      {site.repository_url && <a className="block text-slate-400 hover:text-white" href={site.repository_url} target="_blank" rel="noreferrer">Repository ↗</a>}
                      {!site.deployment_url && !site.repository_url && "—"}
                    </td>
                    {canManage && <td className="min-w-[170px] space-y-3 p-4">
                      <details>
                        <summary className="cursor-pointer text-[10px] text-[#25b99b]">Edit website</summary>
                        <form action={updateWebsite} className="mt-3 min-w-[230px] space-y-2">
                          <input type="hidden" name="returnTo" value="Websites" />
                          <input type="hidden" name="websiteId" value={site.id} />
                          <input name="name" required defaultValue={site.name} aria-label="Website name" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <select name="customerId" defaultValue={site.customer_id || ""} className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]"><option value="">No customer linked</option>{customers.map(customer=><option key={customer.id} value={customer.id}>{customer.name}</option>)}</select>
                          <input name="domain" defaultValue={site.domain} placeholder="Domain" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <input name="hostingProvider" defaultValue={site.hosting_provider} placeholder="Hosting provider" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <input name="repositoryUrl" type="url" defaultValue={site.repository_url} placeholder="Repository URL" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <input name="deploymentUrl" type="url" defaultValue={site.deployment_url} placeholder="Deployment URL" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <select name="status" defaultValue={site.status} className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]">{["draft","preview","live","paused","archived"].map(status=><option key={status} value={status}>{status}</option>)}</select>
                          <label className="flex items-center gap-2 text-[10px] text-slate-300"><input type="checkbox" name="monitorEnabled" defaultChecked={site.monitor_enabled} className="accent-[#25b99b]" /> Enable scheduled monitoring</label>
                          <button className="rounded bg-[#25b99b] px-3 py-2 text-[10px] font-semibold text-[#07130f]">Save changes</button>
                        </form>
                      </details>
                      <div className="space-y-2 rounded-lg border border-white/10 bg-[#111720] p-2"><button type="button" disabled={linkBusy===site.id} onClick={()=>generateRequestLink(site.id)} className="text-[10px] text-[#7ce2c9]">{linkBusy===site.id?"Creating link…":"Customer request link"}</button>{requestLinks[site.id]&&<><a href={requestLinks[site.id]} target="_blank" rel="noreferrer" className="block break-all text-[9px] text-slate-400 underline">Open customer form</a><button type="button" onClick={()=>void navigator.clipboard.writeText(requestLinks[site.id])} className="text-[9px] text-[#25b99b]">Copy link</button></>}</div>
                      <details className="rounded-lg border border-white/10 bg-[#111720] p-2"><summary className="cursor-pointer text-[10px] text-[#7ce2c9]">Analytics tracking code</summary><button type="button" disabled={linkBusy===site.id} onClick={()=>generateTrackingSnippet(site.id)} className="mt-2 text-[9px] text-slate-300">Generate snippet</button>{trackingSnippets[site.id]&&<><code className="mt-2 block break-all whitespace-pre-wrap text-[9px] text-slate-400">{trackingSnippets[site.id]}</code><button type="button" onClick={()=>void navigator.clipboard.writeText(trackingSnippets[site.id])} className="mt-2 text-[9px] text-[#25b99b]">Copy tracking code</button></>}</details>
                      <form action={updateWebsiteStatus} className="flex items-center gap-2">
                        <input type="hidden" name="returnTo" value="Websites" />
                        <input type="hidden" name="websiteId" value={site.id} />
                        <select name="status" defaultValue={site.status} className="min-w-0 rounded-md border border-white/10 bg-[#10151c] px-2 py-2 text-[10px] text-slate-300">
                          {["draft", "preview", "live", "paused", "archived"].map((status) => <option key={status} value={status}>{status}</option>)}
                        </select>
                        <button className="text-[10px] text-[#25b99b]">Save</button>
                      </form>
                      <form action={deleteWebsite}>
                        <input type="hidden" name="returnTo" value="Websites" />
                        <input type="hidden" name="websiteId" value={site.id} />
                        <button className="text-[10px] text-red-400 hover:text-red-300">Delete website</button>
                      </form>
                    </td>}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/10 bg-[#191f28] p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div><h3 className="font-semibold">Add Website</h3><p className="mt-1 text-[10px] text-slate-500">Add the website record to your workspace.</p></div>
              <button onClick={() => setShowForm(false)} className="text-xl text-slate-400">×</button>
            </div>
            <form action={createWebsite} className="space-y-4">
              <input type="hidden" name="returnTo" value="Websites" />
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Website Name *</span><input required name="name" maxLength={160} placeholder="Example Business Website" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Customer</span><select name="customerId" defaultValue="" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"><option value="">No customer linked</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Domain</span><input name="domain" placeholder="example.com" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Hosting Provider</span><input name="hostingProvider" placeholder="Cloudflare Pages, Vercel, etc." className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Git Repository URL</span><input name="repositoryUrl" type="url" placeholder="https://github.com/..." className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Live / Preview URL</span><input name="deploymentUrl" type="url" placeholder="https://..." className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" name="monitorEnabled" className="accent-[#25b99b]" /> Enable scheduled monitoring for this website</label>
              <div className="flex justify-end gap-3 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-slate-400">Cancel</button><button type="submit" className="rounded-lg bg-[#25b99b] px-5 py-2.5 text-xs font-semibold text-[#07130f]">Save Website</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
