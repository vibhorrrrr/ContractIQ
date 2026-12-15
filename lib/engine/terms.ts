// Key-term extraction: the facts a reviewer wants on one card. Every value
// carries the verbatim quote it was read from.

import type { KeyTerm } from "./types";
import { sentenceAt } from "./rules";

type Extractor = { label: string; re: RegExp; value: (m: RegExpMatchArray) => string };

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";

const EXTRACTORS: Extractor[] = [
  {
    label: "Parties",
    re: /between\s+([A-Z][\w&.,' -]{2,80}?)(?:\s*\([^)]*\))?\s*,?\s+and\s+([A-Z][\w&.,' -]{2,80}?)(?:\s*\(|,|\.|\n)/,
    value: (m) => `${m[1].trim().replace(/,$/, "")} · ${m[2].trim().replace(/,$/, "")}`,
  },
  {
    label: "Effective date",
    re: new RegExp(String.raw`(?:effective (?:as of|date[^.]{0,20}?)|dated|as of)\s*(?:the\s*)?((?:${MONTHS})\s+\d{1,2},?\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:day of\s+)?(?:${MONTHS}),?\s+\d{4}|\d{4}-\d{2}-\d{2})`, "i"),
    value: (m) => m[1],
  },
  { label: "Term", re: /(?:initial term|term of this agreement)[^.]{0,60}?(\d+|one|two|three|five)\s*(?:\(\d+\)\s*)?(months?|years?)/i, value: (m) => `${m[1]} ${m[2]}` },
  { label: "Renewal", re: /(automatically renew[^.]{0,80})/i, value: (m) => m[1].replace(/\s+/g, " ").slice(0, 80) },
  { label: "Notice to terminate", re: /(\d+|thirty|sixty|ninety)\s*(?:\(\d+\)\s*)?days'?\s*(?:prior )?(?:written )?notice/i, value: (m) => `${m[1]} days` },
  { label: "Payment terms", re: /(net\s*\d+|within\s*\w+\s*(?:\(\d+\)\s*)?days (?:of|after|from) (?:receipt of )?(?:the |each )?invoice)/i, value: (m) => m[1] },
  { label: "Fees", re: /(?:fees?|pay|price|rate)[^.]{0,80}?((?:USD|EUR|INR|GBP|\$|€|£|₹)\s?[\d,]+(?:\.\d{2})?(?:\s*(?:per|\/)\s*(?:month|year|annum|hour|user))?)/i, value: (m) => m[1] },
  { label: "Liability cap", re: /(?:liability|liable)[^.]{0,200}?(?:not exceed|limited to)\s*([^.;]{5,120})/i, value: (m) => m[1].trim() },
  { label: "Governing law", re: /governed by[^.]{0,40}laws? of\s+(?:the\s+)?([A-Z][\w ,]{2,60}?)(?:[,.;]|\s+without)/, value: (m) => m[1].trim() },
  { label: "Disputes", re: /(arbitration[^.]{0,30}?(?:in|seated in)\s+[A-Z]\w+(?:,?\s[A-Z]\w+)*|courts? (?:of|located in)\s+[A-Z]\w+(?:\s[A-Z]\w+)*)/, value: (m) => m[1].trim() },
];

export function extractTerms(text: string): KeyTerm[] {
  const out: KeyTerm[] = [];
  for (const e of EXTRACTORS) {
    const m = text.match(e.re);
    if (!m || m.index == null) continue;
    const { quote, span } = sentenceAt(text, m.index, m[0].length);
    out.push({ label: e.label, value: e.value(m), quote, span });
  }
  return out;
}
