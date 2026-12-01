"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import * as mammoth from "mammoth";
import readExcelFile from "read-excel-file/browser";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

type Message = { role: "user" | "assistant"; content: string; images?: string[] };
type AttachedFile = { name: string; content: string; size: number; images?: string[] };
const MAX_FILE_SIZE = 1024 * 1024;
const MAX_TOTAL_FILE_CHARS = 24000;
const ALLOWED_FILE_EXTENSIONS = new Set([".txt", ".md", ".csv", ".json", ".ts", ".tsx", ".js", ".jsx", ".css", ".html", ".xml", ".yaml", ".yml", ".sql", ".py", ".java", ".c", ".cpp", ".h", ".sh", ".log", ".pdf", ".docx", ".xlsx", ".png", ".jpg", ".jpeg", ".webp"]);
const suggestions = [
  "Help me plan a professional website for a local restaurant.",
  "Explain how we should build the LocalWeb HQ AI job system.",
  "Help me debug a Next.js or Supabase error.",
  "Create a homepage structure for a small business.",
];

export default function AIAssistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [model, setModel] = useState("qwen2.5-coder:7b");
  const [models, setModels] = useState<string[]>([]);
  const [statusError, setStatusError] = useState("");
  const [chatError, setChatError] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [fileError, setFileError] = useState("");
  const [memory, setMemory] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryMessage, setMemoryMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/ai/chat", { cache: "no-store" }).then(async (response) => {
      const data = await response.json();
      if (!active) return;
      setConnected(Boolean(data.connected));
      if (data.model) setModel(data.model);
      if (Array.isArray(data.models)) setModels(data.models.filter((item: unknown): item is string => typeof item === "string"));
      setMemory(typeof data.memory === "string" ? data.memory : "");
      setStatusError(data.connected ? "" : (data.error || "AI is offline."));
    }).catch(() => {
      if (active) { setConnected(false); setStatusError("Could not check the local AI connection."); }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  async function handleFiles(selected: FileList | null) {
    if (!selected?.length) return;
    setFileError("");
    const additions: AttachedFile[] = [];
    let totalChars = attachedFiles.reduce((sum, file) => sum + file.content.length, 0);
    let imageCount = attachedFiles.reduce((sum, file) => sum + (file.images?.length || 0), 0);
    for (const file of Array.from(selected)) {
      const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      if (!ALLOWED_FILE_EXTENSIONS.has(extension)) { setFileError(`${file.name}: unsupported file type.`); continue; }
      if (file.size > MAX_FILE_SIZE) { setFileError(`${file.name}: file is larger than 1 MB.`); continue; }
      try {
        let content = "";
        let images: string[] | undefined;
        const buffer = await file.arrayBuffer();
        if ([".png",".jpg",".jpeg",".webp"].includes(extension)) {
          if (imageCount >= 4) { setFileError("Attach no more than four images at a time."); continue; }
          const bytes = new Uint8Array(buffer);
          let binary = "";
          for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
          images = [btoa(binary)];
          content = "[Image attached for visual analysis.]";
          imageCount++;
        } else if (extension === ".pdf") {
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
          const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
          const pageText: string[] = [];
          for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, 25); pageNumber++) {
            const page = await pdf.getPage(pageNumber);
            const text = await page.getTextContent();
            pageText.push(text.items.map((item) => ("str" in item ? item.str : "")).join(" "));
          }
          content = pageText.join("\n").slice(0, 16000);
          if (!content.trim()) content = "[PDF contained no extractable text. It may be scanned or image-only.]";
        } else if (extension === ".docx") {
          const result = await mammoth.extractRawText({ arrayBuffer: buffer });
          content = result.value.slice(0, 16000);
        } else if (extension === ".xlsx") {
          const sheets = await readExcelFile(file);
          content = sheets.slice(0, 8).map(({ sheet, data }) => {
            const rows = data.slice(0, 300).map((row) => row.map((cell) => cell instanceof Date ? cell.toISOString() : String(cell ?? "")).join("\t")).join("\n");
            return "SHEET: " + sheet + "\n" + rows;
          }).join("\n\n").slice(0, 16000);
        } else {
          content = await file.text();
          if (content.includes("\u0000")) { setFileError(`${file.name}: unsupported binary file.`); continue; }
        }
        if (totalChars + content.length > MAX_TOTAL_FILE_CHARS) { setFileError("Attachments are limited to 24,000 total extracted text characters per message."); break; }
        additions.push({ name: file.name, content, size: file.size, images });
        totalChars += content.length;
      } catch (error) {
        setFileError(`${file.name}: ${error instanceof Error ? error.message : "could not be processed"}`);
      }
    }
    if (additions.length) setAttachedFiles((current) => [...current, ...additions]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function sendMessage(event?: FormEvent, text?: string) {
    event?.preventDefault();
    const prompt = (text ?? input).trim();
    if ((!prompt && attachedFiles.length === 0) || busy) return;
    const fileContext = attachedFiles.map((file) => `\n\n--- ATTACHED FILE: ${file.name} (${file.size} bytes) ---\n${file.content}\n--- END FILE ---`).join("");
    const content = `${prompt}${fileContext}`.trim();
    const images = attachedFiles.flatMap((file) => file.images || []);
    const nextMessages: Message[] = [...messages, { role: "user", content, ...(images.length ? { images } : {}) }];
    setMessages(nextMessages); setInput(""); setAttachedFiles([]); setBusy(true); setChatError(""); setFileError("");
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: nextMessages.slice(-12), model }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The AI request failed.");
      setMessages([...nextMessages, { role: "assistant", content: data.reply }]);
      if (typeof data.memory === "string") setMemory(data.memory);
      setConnected(true);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : "Something went wrong.");
    } finally { setBusy(false); }
  }

  async function clearMemory() {
    if (!window.confirm("Clear the assistant's saved memory? This cannot be undone.")) return;
    setMemoryBusy(true); setMemoryMessage("");
    try {
      const response = await fetch("/api/ai/chat", { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not clear memory.");
      setMemory(""); setMemoryMessage("Saved memory cleared.");
    } catch (error) {
      setMemoryMessage(error instanceof Error ? error.message : "Could not clear memory.");
    } finally { setMemoryBusy(false); }
  }

  return (
    <div className="flex h-[calc(100vh-76px)] min-h-[560px] flex-col p-4 sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#25b99b]">Local AI Workspace</p><h2 className="mt-2 text-2xl font-semibold">AI Assistant</h2><p className="mt-1 text-xs text-slate-500">Your local coding and website-building assistant.</p></div>
        <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#191f28] px-3 py-2"><span className={`h-2 w-2 rounded-full ${connected ? "bg-[#25b99b]" : "bg-amber-400"}`} /><span className="text-[10px] text-slate-300">{connected ? "Ollama connected" : "AI disconnected"}</span><select aria-label="AI model" value={model} onChange={(event) => setModel(event.target.value)} disabled={!models.length || busy} className="max-w-44 border-l border-white/10 bg-transparent pl-2 text-[10px] text-slate-300 outline-none">{(models.length ? models : [model]).map((item) => <option key={item} value={item} className="bg-[#141b24]">{item}</option>)}</select></div>
      </div>
      {statusError && <div className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">{statusError}</div>}
      <section className="mb-4 rounded-xl border border-[#25b99b]/15 bg-[#14221f] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-100">Assistant memory</p>
            <p className="mt-1 text-[10px] text-slate-400">Saved to your private workspace account and reused in future conversations.</p>
          </div>
          <button type="button" onClick={clearMemory} disabled={memoryBusy || !memory} className="rounded-md border border-white/10 px-3 py-2 text-[10px] text-slate-300 hover:border-red-400/40 hover:text-red-300 disabled:opacity-40">{memoryBusy ? "Clearing…" : "Clear memory"}</button>
        </div>
        <p className="mt-3 whitespace-pre-wrap text-[11px] leading-5 text-slate-300">{memory || "No saved memories yet. As you chat, the assistant will learn useful project details and preferences."}</p>
        {memoryMessage && <p className="mt-2 text-[10px] text-slate-400">{memoryMessage}</p>}
      </section>
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#141b24]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4"><div><p className="text-xs font-semibold text-slate-200">New conversation</p><p className="mt-1 text-[10px] text-slate-500">Powered by your PC&apos;s Ollama model · Memory persists across chats</p></div><button onClick={() => { setMessages([]); setAttachedFiles([]); setChatError(""); setFileError(""); }} className="rounded-md border border-white/10 px-3 py-2 text-[10px] text-slate-400 hover:text-white">New chat</button></div>
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#25b99b]/20 bg-[#25b99b]/10 text-2xl text-[#25b99b]">✳</div><h3 className="mt-5 text-center text-lg font-semibold">What are we building today?</h3><p className="mt-2 text-center text-xs text-slate-500">Ask about websites, code, design, debugging, or the LocalWeb HQ platform.</p><div className="mt-7 grid gap-2 sm:grid-cols-2">{suggestions.map((suggestion) => <button key={suggestion} onClick={() => sendMessage(undefined, suggestion)} disabled={busy || connected === false} className="rounded-lg border border-white/[0.07] bg-[#1a222d] p-4 text-left text-xs text-slate-300 transition hover:border-[#25b99b]/40 hover:bg-[#202b36] disabled:cursor-not-allowed disabled:opacity-50">{suggestion}</button>)}</div></div> : messages.map((message, index) => <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-6 sm:max-w-[75%] ${message.role === "user" ? "bg-[#1c806e] text-white" : "border border-white/[0.06] bg-[#202833] text-slate-200"}`}><p className="mb-1 text-[9px] font-semibold uppercase tracking-wider opacity-60">{message.role === "user" ? "You" : "LocalWeb AI"}</p><div className="whitespace-pre-wrap break-words">{message.content}</div></div></div>)}
          {busy && <div className="text-xs text-slate-500">Local AI is thinking…</div>}<div ref={bottomRef} />
        </div>
        {chatError && <p className="border-t border-red-500/20 bg-red-500/10 px-5 py-3 text-xs text-red-300">{chatError}</p>}
        <form onSubmit={(event) => sendMessage(event)} className="border-t border-white/[0.06] bg-[#111720] p-3 sm:p-4">
          {attachedFiles.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{attachedFiles.map((file, index) => <div key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-md border border-[#25b99b]/20 bg-[#25b99b]/10 px-3 py-2 text-[10px] text-slate-200"><span>📄 {file.name}</span><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachedFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="text-slate-400 hover:text-white">×</button></div>)}</div>}
          {fileError && <p className="mb-2 text-xs text-amber-300">{fileError}</p>}
          <div className="flex items-end gap-3">
            <input ref={fileInputRef} type="file" multiple accept=".txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.css,.html,.xml,.yaml,.yml,.sql,.py,.java,.c,.cpp,.h,.sh,.log,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(event) => handleFiles(event.target.files)} />
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy || connected === false} className="flex shrink-0 items-center gap-2 rounded-lg border border-white/10 px-3 py-3 text-xs text-slate-300 hover:border-[#25b99b]/40 hover:text-white disabled:opacity-40" title="Attach text, PDF, Word, Excel, or image files">＋ <span className="hidden sm:inline">Attach files</span></button>
            <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} rows={2} maxLength={6000} placeholder="Message LocalWeb AI…" className="max-h-36 min-h-12 flex-1 resize-y rounded-lg border border-white/[0.08] bg-[#1a222d] px-4 py-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-[#25b99b]" />
            <button type="submit" disabled={busy || (!input.trim() && attachedFiles.length === 0) || connected === false} className="rounded-lg bg-[#25b99b] px-5 py-3 text-xs font-semibold text-[#07130f] hover:bg-[#39d0af] disabled:cursor-not-allowed disabled:opacity-40">{busy ? "Thinking…" : "Send"}</button>
          </div><p className="mt-2 px-1 text-[9px] text-slate-600">Attach text, PDF, Word, Excel, or image files (up to 1 MB each). Extracted text is capped at 24,000 characters. Image analysis requires an installed Ollama vision model. Review AI suggestions before using them.</p>
        </form>
      </section>
    </div>
  );
}
