"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type SiteFile = {
  id: string;
  customer_id: string;
  file_name: string;
  page_path: string;
  storage_path: string;
  version: number;
  is_current: boolean;
  site_type?: "preview" | "live";
  created_at: string;
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function BusinessWebsiteManager({ customerId, pages, canManage }: {
  customerId: string;
  pages: SiteFile[];
  canManage: boolean;
}) {
  const db = createClient();
  const router = useRouter();
  const [busy, setBusy] = useState<"preview" | "live" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);

  const current = useMemo(() => ({
    preview: pages.filter(p => p.is_current && (p.site_type || "preview") === "preview").sort((a,b) => b.created_at.localeCompare(a.created_at))[0],
    live: pages.filter(p => p.is_current && p.site_type === "live").sort((a,b) => b.created_at.localeCompare(a.created_at))[0],
  }), [pages]);

  async function upload(type: "preview" | "live", file?: File) {
    if (!file || !canManage || busy) return;
    setError(""); setNotice("");
    if (!/\.html?$/i.test(file.name)) { setError("Choose an .html or .htm file."); return; }
    if (file.size > MAX_FILE_SIZE) { setError("HTML files must be 5 MB or smaller."); return; }
    setBusy(type);
    try {
      const { data: { user } } = await db.auth.getUser();
      if (!user) throw new Error("Your session expired. Sign in again.");
      const { data: membership, error: memberError } = await db.from("organization_memberships")
        .select("organization_id,role").eq("user_id", user.id).limit(1).maybeSingle();
      if (memberError || !membership || !["owner","admin"].includes(membership.role)) {
        throw new Error("Only workspace owners and admins can upload website files.");
      }
      const old = current[type];
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 140) || "index.html";
      const storagePath = membership.organization_id + "/" + customerId + "/" + crypto.randomUUID() + "/" + safeName;
      const { error: uploadError } = await db.storage.from("website-html").upload(storagePath, file, {
        contentType: "text/html", upsert: false,
      });
      if (uploadError) throw new Error("Upload failed: " + uploadError.message);
      if (old) {
        const { error: retireError } = await db.from("website_html_pages").update({ is_current: false })
          .eq("id", old.id).eq("organization_id", membership.organization_id);
        if (retireError) {
          await db.storage.from("website-html").remove([storagePath]);
          throw new Error("Could not replace the previous file: " + retireError.message);
        }
      }
      const { error: insertError } = await db.from("website_html_pages").insert({
        organization_id: membership.organization_id,
        customer_id: customerId,
        file_name: file.name,
        page_path: "index.html",
        storage_path: storagePath,
        version: old ? old.version + 1 : 1,
        is_current: true,
        site_type: type,
        created_by: user.id,
      });
      if (insertError) {
        await db.storage.from("website-html").remove([storagePath]);
        throw new Error("File uploaded but its website record could not be saved: " + insertError.message);
      }
      setNotice((type === "live" ? "Live website" : "Preview") + " uploaded successfully.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(null);
    }
  }

  async function openPreview(file: SiteFile) {
    setError("");
    setPreviewBusy(true);
    setPreviewTitle(file.file_name);
    setPreviewUrl("/api/businesses/" + encodeURIComponent(customerId) + "/website-preview?file=" + encodeURIComponent(file.id));
    setPreviewBusy(false);
  }

  async function download(file: SiteFile) {
    const { data, error: urlError } = await db.storage.from("website-html").createSignedUrl(file.storage_path, 60 * 10, { download: file.file_name });
    if (urlError || !data?.signedUrl) { setError("Could not download this file."); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  const liveUrl = typeof window !== "undefined" ? window.location.origin + "/live/" + customerId : "/live/" + customerId;

  function slot(type: "preview" | "live", file?: SiteFile) {
    const isLive = type === "live";
    return (
      <section className="rounded-xl border border-white/[0.08] bg-[#0d141d] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={isLive ? "h-2 w-2 rounded-full bg-[#25b99b]" : "h-2 w-2 rounded-full bg-amber-400"} />
              <h4 className="text-xs font-semibold text-white">{isLive ? "Live website" : "Preview website"}</h4>
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] text-slate-400">{file ? "Uploaded · v" + file.version : "No file yet"}</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">{isLive ? "Public link anyone can open." : "Private review copy; it does not replace the live site."}</p>
            {file && <p className="mt-2 max-w-full break-all text-[10px] text-slate-300">{file.file_name}</p>}
          </div>
          {canManage && <label className="cursor-pointer rounded-lg border border-[#25b99b]/30 px-3 py-2 text-[10px] font-medium text-[#7ce2c9] hover:bg-[#25b99b]/10">
            {busy === type ? "Uploading…" : file ? "Replace file" : "Add HTML file"}
            <input type="file" accept=".html,.htm,text/html" className="hidden" disabled={!!busy} onChange={e => { const chosen = e.target.files?.[0]; e.currentTarget.value = ""; void upload(type, chosen); }} />
          </label>}
        </div>
        {file && <div className="mt-3 flex flex-wrap gap-2">
          {isLive ? <>
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="rounded-md bg-[#25b99b] px-3 py-2 text-[10px] font-semibold text-[#07130f]">Open live website ↗</a>
            <button type="button" onClick={() => navigator.clipboard.writeText(liveUrl).then(() => setNotice("Live website link copied."), () => setError("Could not copy link."))} className="rounded-md border border-white/10 px-3 py-2 text-[10px] text-slate-300">Copy live link</button>
          </> : <button type="button" disabled={previewBusy} onClick={() => void openPreview(file)} className="rounded-md bg-amber-400/10 px-3 py-2 text-[10px] text-amber-200 disabled:opacity-50">{previewBusy ? "Opening…" : "Open preview"}</button>}
          <button type="button" onClick={() => void download(file)} className="rounded-md border border-white/10 px-3 py-2 text-[10px] text-slate-300">Download HTML</button>
        </div>}
      </section>
    );
  }

  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2">
      {slot("preview", current.preview)}
      {slot("live", current.live)}
    </div>
    {notice && <p role="status" className="text-[10px] text-[#7ce2c9]">{notice}</p>}
    {error && <p role="alert" className="whitespace-pre-wrap text-[10px] text-red-300">{error}</p>}
    <p className="text-[9px] text-slate-500">HTML only · 5 MB maximum per file. The live link stays the same when you replace the live file.</p>
    {previewUrl && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#171f29]">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 p-3"><div className="min-w-0"><p className="text-xs font-semibold text-white">Preview website</p><p className="truncate text-[10px] text-slate-500">{previewTitle}</p></div><button type="button" onClick={() => setPreviewUrl("")} className="rounded border border-white/10 px-3 py-2 text-[10px] text-slate-300">Close</button></div>
        <iframe title="Website preview" src={previewUrl} sandbox="allow-scripts allow-forms allow-popups" referrerPolicy="no-referrer" className="min-h-0 flex-1 bg-white" />
      </div>
    </div>}
  </div>;
}
