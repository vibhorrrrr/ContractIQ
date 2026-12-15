// Splits contract text into numbered sections while keeping exact character
// offsets, so every downstream finding can point back at the original text.

import type { Section } from "./types";

const HEADING = new RegExp(
  [
    String.raw`^\s*(?:ARTICLE|Article|SECTION|Section|Clause|CLAUSE)\s+([0-9IVXLC]+(?:\.[0-9]+)*)[.:)]?\s*(.{0,90})$`,
    String.raw`^\s*(\d{1,2}(?:\.\d{1,2}){0,3})[.)]?\s+([A-Z][^\n]{0,90})$`,
    String.raw`^\s*()([A-Z][A-Z &,'/-]{3,60})\.?\s*$`,
  ].join("|"),
);

/** Normalise line endings and odd whitespace without changing offsets meaningfully. */
export function normalise(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

export function segment(text: string): Section[] {
  const lines = text.split("\n");
  const starts: { offset: number; number: string | null; heading: string }[] = [];
  let offset = 0;
  for (const line of lines) {
    const m = line.match(HEADING);
    if (m && line.trim().length > 0 && line.trim().length < 120) {
      const number = (m[1] || m[3] || "").trim() || null;
      const title = (m[2] ?? m[4] ?? m[6] ?? "").trim();
      // Body sentences that merely start with a number ("30 days after...") are not headings.
      const looksLikeSentence = /[a-z]{3,}.*[.;:]$/.test(title) && title.split(" ").length > 9;
      if (!looksLikeSentence) starts.push({ offset, number, heading: title || line.trim() });
    }
    offset += line.length + 1;
  }

  // No structure detected: fall back to paragraph blocks.
  if (starts.length < 2) {
    const out: Section[] = [];
    const re = /[^\n](?:[^\n]|\n(?!\s*\n))*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const body = m[0].trim();
      if (body.length < 20) continue;
      out.push({ id: out.length, heading: body.slice(0, 60), number: null, text: m[0], span: { start: m.index, end: m.index + m[0].length }, types: [] });
    }
    return out;
  }

  const out: Section[] = [];
  if (starts[0].offset > 0 && text.slice(0, starts[0].offset).trim().length > 20) {
    out.push({ id: 0, heading: "Preamble", number: null, text: text.slice(0, starts[0].offset), span: { start: 0, end: starts[0].offset }, types: [] });
  }
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].offset : text.length;
    out.push({ id: out.length, heading: s.heading, number: s.number, text: text.slice(s.offset, end), span: { start: s.offset, end }, types: [] });
  });
  return out;
}
