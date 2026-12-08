"use client";

import { useMemo, useRef, useState } from "react";

type BusinessRow = { business_name: string; contact_name: string; email: string; phone: string; website: string; address: string; industry: string; lead_source: string; notes: string };
const headers = ["business_name", "contact_name", "email", "phone", "website", "address", "industry", "lead_source", "notes"];

function parseCsv(input: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell.length === 0) quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (quoted) throw new Error("CSV has an unfinished quotation mark.");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

export default function ImportCsvPanel({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<BusinessRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  function clearSelection() {
    setRows([]); setFileName(""); setError(""); setMessage("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }
  const invalid = useMemo(() => rows.flatMap((r, i) => {
    const issues = [];
    if (!r.business_name.trim()) issues.push("business name required");
    if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) issues.push("invalid email");
    if (r.website.length > 500 || r.address.length > 500 || r.industry.length > 120 || r.lead_source.length > 120) issues.push("field too long");
    if (r.business_name.length > 160 || r.contact_name.length > 160 || r.email.length > 254 || r.phone.length > 40 || r.notes.length > 4000) issues.push("field too long");
    return issues.length ? [{ line: i + 2, issues }] : [];
  }), [rows]);

  async function selectFile(file?: File) {
    setRows([]); setError(""); setMessage(""); setFileName("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv") || file.size > 2 * 1024 * 1024) {
      setError("Choose a CSV file smaller than 2 MB."); return;
    }
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.length < 2) throw new Error("CSV needs a header and at least one business.");
      const actual = parsed[0].map((h) => h.trim().replace(/^\uFEFF/, "").toLowerCase());
      if (actual.length !== headers.length || headers.some((h, i) => actual[i] !== h))
        throw new Error("Headers must be exactly: " + headers.join(", "));
      if (parsed.length > 501) throw new Error("Maximum 500 prospects per import.");
      if (parsed.slice(1).some((row) => row.length > headers.length)) throw new Error("Each row must contain exactly the nine supported columns. Check for extra commas or columns.");
      setRows(parsed.slice(1).map((v) => ({
        business_name: v[0]?.trim() || "", contact_name: v[1]?.trim() || "", email: v[2]?.trim() || "",
        phone: v[3]?.trim() || "", website: v[4]?.trim() || "", address: v[5]?.trim() || "", industry: v[6]?.trim() || "", lead_source: v[7]?.trim() || "", notes: v[8]?.trim() || "",
      })));
      setFileName(file.name);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to read CSV."); }
  }

  async function importRows() {
    if (!canManage || !rows.length || invalid.length || loading) return;
    setLoading(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/businesses/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Import failed.");
      setMessage(`Imported ${result.imported} prospects successfully.`);
      clearSelection();
      window.location.reload();
    } catch (e) { setError(e instanceof Error ? e.message : "Import failed."); }
    finally { setLoading(false); }
  }

  return <div className="space-y-6 p-5 sm:p-8">
    <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Workspace tools</p><h2 className="mt-2 text-2xl font-semibold">Import prospects from CSV</h2><p className="mt-2 text-xs text-slate-400">Choose your Google Sheets or Excel CSV, review the rows, then add them to Potential Businesses.</p></div>
    {!canManage ? <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-5 text-sm text-amber-200">Only owners and admins can import businesses.</p> : <>
      <section className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">1. Select your CSV file</h3><p className="mt-1 text-[10px] text-slate-500">Maximum 2 MB · 500 rows per import</p></div><a href="/business-import-template.csv" download className="rounded-lg border border-[#25b99b]/30 px-4 py-3 text-xs text-[#7ce2c9]">↓ Download template</a></div>
        <label className="mt-5 flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-white/15 bg-[#10151c] px-5 py-10 text-center"><span className="text-3xl text-[#25b99b]">⇧</span><span className="mt-3 text-sm font-semibold">{fileName || "Click to choose a CSV file"}</span><span className="mt-1 text-[10px] text-slate-500">.csv files only</span><input ref={fileInputRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => selectFile(e.target.files?.[0])}/></label>
      </section>
      {rows.length > 0 && <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#191f28]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-5"><div><h3 className="text-sm font-semibold">2. Review import</h3><p className="mt-1 text-[10px] text-slate-500">{rows.length} rows · {fileName}</p></div><div className="flex items-center gap-3"><span className={invalid.length ? "text-xs text-red-300" : "text-xs text-[#7ce2c9]"}>{invalid.length ? `${invalid.length} invalid rows` : "All rows valid"}</span><button type="button" onClick={clearSelection} disabled={loading} className="rounded-lg border border-red-400/30 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-400/10 disabled:opacity-40">Clear selection</button></div></div>
        <div className="max-h-[420px] overflow-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="sticky top-0 bg-[#202833] text-[9px] uppercase text-slate-400"><tr>{["Business","Contact","Email","Phone","Website","Address","Industry","Lead source","Notes"].map((h)=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.slice(0,100).map((r,i)=><tr key={i} className="border-t border-white/[0.06]"><td className="p-3">{r.business_name || <span className="text-red-300">Missing</span>}</td><td className="p-3">{r.contact_name || "—"}</td><td className="p-3">{r.email || "—"}</td><td className="p-3">{r.phone || "—"}</td><td className="p-3">{r.website || "—"}</td><td className="p-3">{r.address || "—"}</td><td className="p-3">{r.industry || "—"}</td><td className="p-3">{r.lead_source || "—"}</td><td className="p-3">{r.notes || "—"}</td></tr>)}</tbody></table></div>
        {rows.length > 100 && <p className="p-3 text-[10px] text-slate-500">Previewing first 100 rows; all rows will be imported.</p>}
        {invalid.length > 0 && <div className="space-y-1 p-4 text-xs text-red-300">{invalid.map((v)=><p key={v.line}>Row {v.line}: {v.issues.join(", ")}</p>)}</div>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] p-5"><p className="text-[10px] text-slate-500">Existing businesses are not modified.</p><button disabled={!!invalid.length || loading} onClick={importRows} className="rounded-lg bg-[#25b99b] px-5 py-3 text-xs font-semibold text-[#07130f] disabled:opacity-40">{loading ? "Importing…" : `Import ${rows.length} prospects`}</button></div>
      </section>}
    </>}
    {error && <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-300">{error}</div>}
    {message && <div role="status" className="rounded-lg border border-[#25b99b]/20 bg-[#25b99b]/10 p-4 text-xs text-[#7ce2c9]">{message}</div>}
    <section className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
      <h3 className="text-sm font-semibold">Spreadsheet layout and column instructions</h3>
      <p className="mt-2 text-xs leading-5 text-slate-400">Set up your spreadsheet in Google Sheets or Microsoft Excel. Keep the first row exactly as shown below, then enter one business on each row.</p>
      <code className="mt-4 block overflow-x-auto rounded-lg bg-[#10151c] p-3 text-[10px] text-[#7ce2c9]">{headers.join(",")}</code>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs">
        <thead className="text-[9px] uppercase tracking-wider text-slate-500"><tr><th className="p-3">Column header</th><th className="p-3">What to enter</th><th className="p-3">Required?</th></tr></thead>
        <tbody className="text-slate-300">
          {[
            ["business_name","Business or company name","Yes"],
            ["contact_name","Main contact person","No"],
            ["email","Contact email address","No"],
            ["phone","Contact phone number","No"],
            ["website","Business website URL","No"],
            ["address","Business address","No"],
            ["industry","Business industry","No"],
            ["lead_source","Where you found this business","No"],
            ["notes","Internal notes about the business","No"],
          ].map(([field, description, required]) => <tr key={field} className="border-t border-white/[0.06]"><td className="p-3 font-mono text-[#7ce2c9]">{field}</td><td className="p-3">{description}</td><td className="p-3">{required}</td></tr>)}
        </tbody>
      </table></div>
    </section>
    <section className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
      <h3 className="text-sm font-semibold">How to prepare your spreadsheet</h3>
      <ol className="mt-4 list-decimal space-y-3 pl-5 text-xs leading-5 text-slate-400">
        <li>Open Google Sheets or Microsoft Excel and create a blank spreadsheet.</li>
        <li>Copy all nine column headers above into cells A1 through I1, in the same order. Do not rename, remove, or rearrange them.</li>
        <li>Starting on row 2, enter one business per row. Put each value under its matching column.</li>
        <li>Only the business name is required. Contact name, email, phone, and notes may be left blank.</li>
        <li>Every imported row is saved as a new prospect. You can update its stage later from the Prospects page.</li>
        <li>When finished, export or download the spreadsheet as a CSV file (comma-separated values), not as an .xlsx file.</li>
        <li>Return here, choose the CSV file, review the preview and any errors, then select Import.</li>
      </ol>
    </section>
    <section className="rounded-xl border border-white/[0.07] bg-[#191f28] p-5">
      <h3 className="text-sm font-semibold">Example spreadsheet row</h3>
      <div className="mt-3 overflow-x-auto rounded-lg bg-[#10151c] p-3">
        <code className="whitespace-nowrap text-[10px] text-[#7ce2c9]">{headers.join(",")}</code>
        <p className="mt-3 whitespace-nowrap text-[10px] text-slate-300">Example Cafe,Jamie Smith,jamie@example.com,(270) 555-0100,https://example.com,123 Main St,Restaurant,Local search,Interested in a new website</p>
      </div>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-[11px] leading-5 text-slate-400">
        <li>Keep the header row in the file.</li>
        <li>If a value contains a comma, such as a note or address, the spreadsheet CSV export will handle the quoting automatically.</li>
        <li>Do not put multiple businesses in one row.</li>
        <li>Imports can contain up to 500 prospects at a time. Existing businesses are not updated or overwritten.</li>
      </ul>
    </section>
  </div>;
}
