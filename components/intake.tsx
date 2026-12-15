"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SAMPLES } from "@/lib/samples";
import { extractText } from "@/lib/extract";

export const DOC_KEY = "contractiq.doc";
export type Doc = { name: string; text: string; perspective?: "customer" | "vendor" | "neutral" };

export function saveDoc(doc: Doc) {
  sessionStorage.setItem(DOC_KEY, JSON.stringify(doc));
}

export function Intake({ onLoad }: { onLoad?: (d: Doc) => void }) {
  const router = useRouter();
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const open = (d: Doc) => {
    saveDoc(d);
    if (onLoad) onLoad(d);
    else router.push("/review");
  };

  const readFile = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error("Files up to 15 MB are supported.");
      const text = await extractText(file, setStatus);
      if (text.trim().length < 80) throw new Error("Could not find enough text in this file.");
      open({ name: file.name, text });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div
        className={`drop${over ? " over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) readFile(f); }}
      >
        <div style={{ fontWeight: 600 }}>{busy ? status ?? "Reading document…" : "Drop a contract here"}</div>
        <div className="muted" style={{ fontSize: 13.5, margin: "4px 0 12px" }}>PDF (including scans), DOCX or TXT. Read locally: the file is not uploaded.</div>
        <button className="btn" onClick={() => input.current?.click()} disabled={busy}>Choose file</button>
        <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); }} />
        <textarea placeholder="…or paste contract text" value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Contract text" />
        {paste.trim().length > 0 && (
          <button className="btn primary" style={{ marginTop: 10 }} disabled={paste.trim().length < 80} onClick={() => open({ name: "Pasted contract", text: paste })}>
            Review pasted text
          </button>
        )}
        {error && <div className="error" role="alert">{error}</div>}
      </div>
      <div className="samples">
        <span className="eyebrow">Or try a sample</span>
        {SAMPLES.map((s) => (
          <button key={s.id} className="sample" onClick={() => open({ name: s.title, text: s.text, perspective: s.perspective })}>
            <b>{s.title}</b>
            <span>{s.blurb}</span>
            <em>Open →</em>
          </button>
        ))}
      </div>
    </div>
  );
}
