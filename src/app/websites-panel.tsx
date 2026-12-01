"use client";

import { useMemo, useState } from "react";
import { createWebsite, deleteWebsite, updateWebsiteStatus } from "@/app/auth/actions";

type Website = {
  id: string;
  name: string;
  domain: string;
  status: string;
  hosting_provider: string;
  repository_url: string;
  deployment_url: string;
  customer_id: string | null;
};
type Customer = { id: string; name: string };

const statusStyles: Record<string, string> = {
  draft: "bg-slate-500/10 text-slate-300",
  preview: "bg-amber-500/10 text-amber-300",
  live: "bg-emerald-500/10 text-emerald-300",
  paused: "bg-orange-500/10 text-orange-300",
  archived: "bg-red-500/10 text-red-300",
};

export default function WebsitesPanel({ websites, customers }: { websites: Website[]; customers: Customer[] }) {
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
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
        <button onClick={() => setShowForm(true)} className="rounded-lg bg-[#25b99b] px-4 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af]">+ Add Website</button>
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
                <tr><th className="p-4">Website</th><th className="p-4">Domain</th><th className="p-4">Status</th><th className="p-4">Hosting</th><th className="p-4">Links</th><th className="p-4">Actions</th></tr>
              </thead>
              <tbody>
                {filtered.map((site) => (
                  <tr key={site.id} className="border-t border-white/[0.06] align-top">
                    <td className="p-4 font-medium text-slate-200">{site.name}</td>
                    <td className="p-4 text-slate-400">{site.domain || "—"}</td>
                    <td className="p-4"><span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold capitalize ${statusStyles[site.status] || statusStyles.draft}`}>{site.status.replace("_", " ")}</span></td>
                    <td className="p-4 text-slate-400">{site.hosting_provider || "—"}</td>
                    <td className="space-y-2 p-4">
                      {site.deployment_url && <a className="block text-[#25b99b] hover:underline" href={site.deployment_url} target="_blank" rel="noreferrer">Open site ↗</a>}
                      {site.repository_url && <a className="block text-slate-400 hover:text-white" href={site.repository_url} target="_blank" rel="noreferrer">Repository ↗</a>}
                      {!site.deployment_url && !site.repository_url && "—"}
                    </td>
                    <td className="min-w-[150px] space-y-3 p-4">
                      <form action={updateWebsiteStatus} className="flex items-center gap-2">
                        <input type="hidden" name="websiteId" value={site.id} />
                        <select name="status" defaultValue={site.status} className="min-w-0 rounded-md border border-white/10 bg-[#10151c] px-2 py-2 text-[10px] text-slate-300">
                          {["draft", "preview", "live", "paused", "archived"].map((status) => <option key={status} value={status}>{status}</option>)}
                        </select>
                        <button className="text-[10px] text-[#25b99b]">Save</button>
                      </form>
                      <form action={deleteWebsite}>
                        <input type="hidden" name="websiteId" value={site.id} />
                        <button className="text-[10px] text-red-400 hover:text-red-300">Delete website</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/10 bg-[#191f28] p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div><h3 className="font-semibold">Add Website</h3><p className="mt-1 text-[10px] text-slate-500">Add the website record to your workspace.</p></div>
              <button onClick={() => setShowForm(false)} className="text-xl text-slate-400">×</button>
            </div>
            <form action={createWebsite} className="space-y-4">
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Website Name *</span><input required name="name" maxLength={160} placeholder="Example Business Website" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Customer</span><select name="customerId" defaultValue="" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"><option value="">No customer linked</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Domain</span><input name="domain" placeholder="example.com" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Hosting Provider</span><input name="hostingProvider" placeholder="Cloudflare Pages, Vercel, etc." className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Git Repository URL</span><input name="repositoryUrl" type="url" placeholder="https://github.com/..." className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Live / Preview URL</span><input name="deploymentUrl" type="url" placeholder="https://..." className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <div className="flex justify-end gap-3 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-slate-400">Cancel</button><button type="submit" className="rounded-lg bg-[#25b99b] px-5 py-2.5 text-xs font-semibold text-[#07130f]">Save Website</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
