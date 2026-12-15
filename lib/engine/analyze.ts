import type { Analysis, ClauseType, Finding, Perspective, Severity } from "./types";
import { normalise, segment } from "./segment";
import { classify, EXPECTED, LABELS, PATTERNS } from "./taxonomy";
import { runRules } from "./rules";
import { extractTerms } from "./terms";

export const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 3.2, high: 1.8, medium: 0.9, low: 0.35, info: 0 };
const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

const MISSING: Partial<Record<ClauseType, { severity: Severity; why: string; ask: string }>> = {
  liability: { severity: "high", why: "With no limitation of liability, exposure is governed by general law and is effectively uncapped.", ask: "Add a mutual cap (e.g. 12 months of fees) and an exclusion of indirect and consequential loss." },
  termination: { severity: "medium", why: "Without termination rights it is unclear how either side can exit, even after a serious breach.", ask: "Add termination for material breach with a 30-day cure period, and for insolvency." },
  governing_law: { severity: "medium", why: "Without a governing law clause, which country's law applies can itself become a dispute.", ask: "Name one governing law, ideally your own jurisdiction." },
  confidentiality: { severity: "medium", why: "Information shared under the agreement has no contractual protection.", ask: "Add mutual confidentiality obligations that survive termination." },
  dispute_resolution: { severity: "low", why: "No forum is agreed for disputes.", ask: "Name the courts or arbitral seat that will hear disputes." },
  payment: { severity: "low", why: "Payment timing and late-payment consequences are not defined.", ask: "State fees, invoicing and payment terms explicitly." },
  term: { severity: "low", why: "The duration of the agreement is not stated.", ask: "State the start date, the initial term and what happens at the end of it." },
};

export function analyze(raw: string, perspective: Perspective = "customer"): Analysis {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const text = normalise(raw);
  const sections = segment(text).map((s) => ({ ...s, types: classify(s) }));
  const sectionOf = (offset: number) => sections.find((s) => offset >= s.span.start && offset < s.span.end)?.id ?? null;

  const findings: Finding[] = runRules(text, perspective, sectionOf);

  // Coverage: a type is present if a section is classified as it, or (for short
  // unstructured texts) if its strongest pattern appears anywhere.
  const coverage = (Object.keys(LABELS) as ClauseType[]).map((type) => {
    const secs = sections.filter((s) => s.types.some((x) => x.type === type)).map((s) => s.id);
    const present = secs.length > 0 || PATTERNS[type].some(([re, w]) => w >= 2.5 && re.test(text));
    return { type, present, sections: secs };
  });

  for (const type of EXPECTED) {
    const c = coverage.find((x) => x.type === type)!;
    const m = MISSING[type];
    if (!c.present && m) {
      findings.push({ id: `missing-${type}`, rule: `missing-${type}`, title: `No ${LABELS[type].toLowerCase()} clause`, type, severity: m.severity, why: m.why, ask: m.ask, quote: null, span: null, sectionId: null });
    }
  }

  findings.sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) || (a.span?.start ?? 1e9) - (b.span?.start ?? 1e9));

  // Saturating score: a few critical issues dominate, many lows add up slowly.
  const load = findings.reduce((s, f) => s + SEVERITY_WEIGHT[f.severity], 0);
  const score = Math.round(10 * (1 - Math.exp(-load / 7)) * 10) / 10;
  const grade = score >= 7.5 ? "Severe" : score >= 5 ? "High" : score >= 2.5 ? "Moderate" : "Low";

  const counts = ORDER.slice(0, 4).map((s) => [s, findings.filter((f) => f.severity === s).length] as const).filter(([, n]) => n > 0);
  const top = findings.filter((f) => f.severity === "critical" || f.severity === "high").slice(0, 3).map((f) => f.title.toLowerCase());
  const missing = findings.filter((f) => f.rule.startsWith("missing-")).map((f) => LABELS[f.type].toLowerCase());
  const summary = [
    `${grade} risk (${score}/10) from the ${perspective === "neutral" ? "neutral" : perspective === "customer" ? "customer's" : "provider's"} side: ${counts.length ? counts.map(([s, n]) => `${n} ${s}`).join(", ") : "no flagged issues"}.`,
    top.length ? `Biggest issues: ${top.join("; ")}.` : "No critical or high-severity issues were detected.",
    missing.length ? `Missing protections: ${missing.join(", ")}.` : `All ${EXPECTED.length} core clause types are present.`,
  ];

  const ms = Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 10) / 10;
  return { documentChars: text.length, sections, findings, terms: extractTerms(text), coverage, score, grade, perspective, summary, ms };
}
