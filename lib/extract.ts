// Client-side text extraction. Files are read in the browser and never uploaded.
// Scanned PDFs (no text layer) are OCR'd in the browser with Tesseract.js.

export type Progress = (message: string) => void;

const MAX_OCR_PAGES = 15;

export async function extractText(file: File, onProgress: Progress = () => {}): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdfText(file, onProgress);
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth/mammoth.browser");
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value;
  }
  if (name.endsWith(".doc")) throw new Error("Legacy .doc files are not supported. Save as .docx or PDF.");
  return file.text();
}

async function pdfText(file: File, onProgress: Progress): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // Rebuild lines from y-positions so numbered headings stay on their own line.
    let lastY: number | null = null;
    let line = "";
    const lines: string[] = [];
    for (const item of content.items as { str: string; transform: number[] }[]) {
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ""; }
      line += item.str;
      lastY = y;
    }
    lines.push(line);
    pages.push(lines.join("\n"));
  }
  const text = unwrap(pages.join("\n\n").replace(/[ \t]+\n/g, "\n").trim());
  if (text.length >= 50) return text;
  return ocr(doc, onProgress);
}

type PdfDoc = Awaited<ReturnType<typeof import("pdfjs-dist")["getDocument"]>["promise"]>;

/** Renders each page to a canvas and runs English OCR on it, entirely in the browser. */
async function ocr(doc: PdfDoc, onProgress: Progress): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const pages = Math.min(doc.numPages, MAX_OCR_PAGES);
  onProgress("Scanned PDF detected: loading OCR engine…");
  const worker = await createWorker("eng");
  try {
    const out: string[] = [];
    for (let i = 1; i <= pages; i++) {
      onProgress(`Reading scanned page ${i} of ${pages}…`);
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
      const { data } = await worker.recognize(canvas);
      out.push(data.text);
    }
    const text = unwrap(out.join("\n\n").trim());
    if (text.length < 50) throw new Error("Could not read any text from this scan.");
    if (doc.numPages > pages) onProgress(`Only the first ${pages} pages were read.`);
    return text;
  } finally {
    await worker.terminate();
  }
}

const HEADING = /^\s*((\d{1,2}(\.\d{1,2})*[.)]?\s+[A-Z])|((ARTICLE|Article|SECTION|Section)\s)|([A-Z][A-Z &,'/-]{3,60}\s*$))/;

/** Re-joins lines that PDF layout wrapped mid-sentence, keeping headings and paragraph breaks. */
export function unwrap(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    const joinable = prev !== undefined && prev.trim().length > 40 && !/[.:;!?]\s*$/.test(prev) && line.trim().length > 0 && !HEADING.test(line) && !HEADING.test(prev);
    if (joinable) out[out.length - 1] = `${prev.replace(/-\s*$/, "-").trimEnd()} ${line.trimStart()}`;
    else out.push(line);
  }
  return out.join("\n");
}
