"use client";

import { useMemo, useState } from "react";
import { createProject, deleteProject, updateProject, updateProjectDetails } from "@/app/auth/actions";

type Project = {
  id: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  customer_id: string | null;
  website_id: string | null;
  customer_name: string;
  website_name: string;
};
type Option = { id: string; name: string };

const statusStyles: Record<string, string> = {
  planned: "bg-slate-500/10 text-slate-300",
  in_progress: "bg-sky-500/10 text-sky-300",
  review: "bg-amber-500/10 text-amber-300",
  completed: "bg-emerald-500/10 text-emerald-300",
  cancelled: "bg-red-500/10 text-red-300",
};
const priorities: Record<string, string> = {
  low: "text-slate-400",
  normal: "text-slate-300",
  high: "text-amber-300",
  urgent: "text-red-300",
};

export default function ProjectsPanel({ projects, customers, websites, canManage }: {
  projects: Project[];
  customers: Option[];
  websites: Option[];
  canManage: boolean;
}) {
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => projects.filter((project) =>
    `${project.name} ${project.customer_name} ${project.website_name}`.toLowerCase().includes(search.toLowerCase())
  ), [projects, search]);

  return (
    <div className="p-5 sm:p-8">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Workspace Management</p>
          <h2 className="mt-2 text-2xl font-semibold">Projects</h2>
          <p className="mt-1 text-xs text-slate-500">Organize work for customers and their websites.</p>
        </div>
        {canManage && <button onClick={() => setShowForm(true)} className="rounded-lg bg-[#25b99b] px-4 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af]">+ New Project</button>}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Total Projects", projects.length],
          ["In Progress", projects.filter((p) => p.status === "in_progress").length],
          ["In Review", projects.filter((p) => p.status === "review").length],
          ["Completed", projects.filter((p) => p.status === "completed").length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-white/[0.06] bg-[#191f28] p-5">
            <p className="text-[10px] text-slate-500">{label}</p>
            <p className="mt-3 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#191f28]">
        <div className="border-b border-white/[0.06] p-4">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search projects, customers, or websites..." className="w-full rounded-lg border border-white/[0.08] bg-[#111720] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" />
        </div>
        {filtered.length === 0 ? (
          <div className="p-14 text-center">
            <p className="text-sm font-medium">{projects.length ? "No matching projects" : "No projects yet"}</p>
            <p className="mt-2 text-xs text-slate-500">Create a project to organize work and track its progress.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[9px] uppercase tracking-wider text-slate-500">
                <tr><th className="p-4">Project</th><th className="p-4">Customer / Website</th><th className="p-4">Priority</th><th className="p-4">Status</th>{canManage && <th className="p-4">Actions</th>}</tr>
              </thead>
              <tbody>
                {filtered.map((project) => (
                  <tr key={project.id} className="border-t border-white/[0.06] align-top">
                    <td className="min-w-[190px] p-4">
                      <p className="font-medium text-slate-200">{project.name}</p>
                      {project.description && <p className="mt-1 max-w-xs text-[10px] leading-5 text-slate-500">{project.description}</p>}
                    </td>
                    <td className="min-w-[160px] p-4">
                      <p className="text-slate-300">{project.customer_name || "No customer"}</p>
                      <p className="mt-1 text-[10px] text-slate-500">{project.website_name || "No website linked"}</p>
                    </td>
                    <td className={`p-4 font-semibold capitalize ${priorities[project.priority] || priorities.normal}`}>{project.priority}</td>
                    <td className="p-4"><span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold ${statusStyles[project.status] || statusStyles.planned}`}>{project.status.replace("_", " ")}</span></td>
                    {canManage && <td className="min-w-[185px] space-y-3 p-4">
                      <form action={updateProject} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="returnTo" value="Projects" />
                        <input type="hidden" name="projectId" value={project.id} />
                        <select name="status" defaultValue={project.status} className="min-w-0 rounded-md border border-white/10 bg-[#10151c] px-2 py-2 text-[10px] text-slate-300">
                          {["planned", "in_progress", "review", "completed", "cancelled"].map((status) => <option key={status} value={status}>{status.replace("_", " ")}</option>)}
                        </select>
                        <select name="priority" defaultValue={project.priority} className="min-w-0 rounded-md border border-white/10 bg-[#10151c] px-2 py-2 text-[10px] text-slate-300">
                          {["low", "normal", "high", "urgent"].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                        </select>
                        <button className="text-[10px] text-[#25b99b]">Save</button>
                      </form>
                      <details>
                        <summary className="cursor-pointer text-[10px] text-[#25b99b]">Edit project details</summary>
                        <form action={updateProjectDetails} className="mt-3 min-w-[230px] space-y-2">
                          <input type="hidden" name="returnTo" value="Projects" />
                          <input type="hidden" name="projectId" value={project.id} />
                          <input name="name" required maxLength={160} defaultValue={project.name} className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <textarea name="description" maxLength={2000} rows={3} defaultValue={project.description} placeholder="Project notes and scope" className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]" />
                          <select name="customerId" defaultValue={project.customer_id || ""} className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]"><option value="">No customer</option>{customers.map(customer=><option key={customer.id} value={customer.id}>{customer.name}</option>)}</select>
                          <select name="websiteId" defaultValue={project.website_id || ""} className="w-full rounded border border-white/10 bg-[#10151c] px-2 py-2 text-[10px]"><option value="">No website</option>{websites.map(website=><option key={website.id} value={website.id}>{website.name}</option>)}</select>
                          <button className="rounded bg-[#25b99b] px-3 py-2 text-[10px] font-semibold text-[#07130f]">Save details</button>
                        </form>
                      </details>
                      <form action={deleteProject}>
                        <input type="hidden" name="returnTo" value="Projects" />
                        <input type="hidden" name="projectId" value={project.id} />
                        <button className="text-[10px] text-red-400 hover:text-red-300">Delete project</button>
                      </form>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showForm && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-white/10 bg-[#191f28] p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div><h3 className="font-semibold">Create Project</h3><p className="mt-1 text-[10px] text-slate-500">Connect work to a customer and website.</p></div>
              <button onClick={() => setShowForm(false)} className="text-xl text-slate-400">×</button>
            </div>
            <form action={createProject} className="space-y-4">
              <input type="hidden" name="returnTo" value="Projects" />
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Project Name *</span><input required name="name" maxLength={160} placeholder="Website redesign" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Description</span><textarea name="description" maxLength={2000} rows={3} placeholder="What needs to be done?" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]" /></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Customer</span><select name="customerId" defaultValue="" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"><option value="">No customer linked</option>{customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Website</span><select name="websiteId" defaultValue="" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-4 py-3 text-xs outline-none focus:border-[#25b99b]"><option value="">No website linked</option>{websites.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Priority</span><select name="priority" defaultValue="normal" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-3 py-3 text-xs"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
                <label className="block"><span className="mb-2 block text-[10px] text-slate-400">Status</span><select name="status" defaultValue="planned" className="w-full rounded-lg border border-white/[0.08] bg-[#10151c] px-3 py-3 text-xs"><option value="planned">Planned</option><option value="in_progress">In progress</option><option value="review">Review</option><option value="completed">Completed</option></select></label>
              </div>
              <div className="flex justify-end gap-3 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-slate-400">Cancel</button><button type="submit" className="rounded-lg bg-[#25b99b] px-5 py-2.5 text-xs font-semibold text-[#07130f]">Save Project</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
