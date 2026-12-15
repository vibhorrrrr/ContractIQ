import type { Metadata } from "next";
import { RULES } from "@/lib/engine/rules";
import { EXPECTED, LABELS } from "@/lib/engine/taxonomy";
import { SAMPLES } from "@/lib/samples";

export const metadata: Metadata = { title: "How it works" };

const HARMS = { customer: "Customer / individual", vendor: "Provider", both: "Both sides" } as const;

export default function Method() {
  return (
    <div className="wrap prose">
      <span className="eyebrow">How it works</span>
      <h1>Rules you can read, evidence you can check</h1>
      <p>
        ContractIQ is deterministic: the same document always produces the same review, and every flag can be traced to a
        rule on this page and a character range in your contract. It runs entirely in your browser.
      </p>

      <h2>1. Sections</h2>
      <p>The text is split into sections using numbered headings (1., 1.1, Section 4, ARTICLE II) and capitalised titles, keeping exact character offsets. Unstructured text falls back to paragraphs.</p>

      <h2>2. Clause types</h2>
      <p>
        Each section is scored against weighted phrase patterns for {Object.keys(LABELS).length} clause types. A match in the
        heading counts double, repeated matches saturate, and a section can hold up to three types. Seven types are expected
        in most agreements ({EXPECTED.map((t) => LABELS[t].toLowerCase()).join(", ")}); when one is missing, that is reported as a finding.
      </p>

      <h2>3. Red-flag rules</h2>
      <p>
        Rules parse the numbers that matter (notice windows, liability caps in months, non-compete length, payment days, breach
        notification hours) and set severity from them. Each rule records which side it hurts: from the other side's
        perspective its severity drops two levels, so you see your own risk first.
      </p>
      <table className="rules">
        <thead><tr><th>Rule</th><th>Clause</th><th>Hurts</th></tr></thead>
        <tbody>
          {RULES.map((r) => (
            <tr key={r.id}><td><b>{r.title}</b><br /><span className="muted" style={{ fontSize: 13 }}>{r.why}</span></td><td>{LABELS[r.type]}</td><td>{HARMS[r.harms]}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>4. Score</h2>
      <p>
        Severities carry weights (critical 3.2, high 1.8, medium 0.9, low 0.35) and the score is 10 × (1 − e<sup>−load/7</sup>):
        a few critical issues dominate, while many minor ones add up slowly. Grades: Low under 2.5, Moderate under 5, High under 7.5, Severe above.
      </p>

      <h2>5. Optional AI review</h2>
      <p>
        When the deployment has an Anthropic API key, a second opinion is available from Claude. It must quote the contract for
        every point, and the server discards any point whose quote is not found verbatim in the document, so the AI cannot
        introduce clauses that are not there. Limited to 10 reviews per hour per visitor.
      </p>

      <h2>6. Tested on labelled contracts</h2>
      <p>
        The {SAMPLES.length} sample contracts are fixtures: the test suite checks that every expected rule fires, that rules
        which should stay quiet do, that every quote matches its character range exactly, and that the balanced NDA scores
        far below the one-sided SaaS agreement.
      </p>
      <h2>7. Benchmarked on real contracts</h2>
      <p>
        Clause detection is measured against CUAD, 510 commercial contracts labelled by lawyers (The Atticus Project, CC BY 4.0).
        Patterns were tuned on 408 contracts and tested once on the 102 held out: macro precision 84.3%, recall 74.0%, F1 78.2%.
        Governing law (93% F1) and assignment (89%) are strongest; termination for convenience (54%) is weakest.
      </p>
      <h2>Limits</h2>
      <ul>
        <li>Pattern rules catch common drafting, not every possible wording. A clean result is not a guarantee.</li>
        <li>Scanned PDFs need OCR first. Tables and footnotes may lose structure on extraction.</li>
        <li>ContractIQ is decision support, not legal advice.</li>
      </ul>
    </div>
  );
}
