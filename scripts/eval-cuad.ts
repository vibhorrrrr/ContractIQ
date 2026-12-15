// Benchmarks clause detection against CUAD v1 (The Atticus Project, CC BY 4.0):
// 510 commercial contracts with lawyer-labelled clause spans.
//
//   npx tsx scripts/eval-cuad.ts path/to/CUADv1.json path/to/test.json
//
// For each mapped category we compare document-level presence: did CUAD's
// annotators find the clause, and did ContractIQ? Patterns were tuned only on
// the 408 development contracts; the 102 contracts of CUAD's official test
// split are reported separately as held-out results.

import { readFileSync, writeFileSync } from "node:fs";
import { analyze } from "../lib/engine/analyze";
import type { ClauseType } from "../lib/engine/types";

type Squad = { data: { title: string; paragraphs: { context: string; qas: { id: string; answers: { text: string }[] }[] }[] }[] };

/** CUAD categories mapped onto ContractIQ outputs (a clause type or a specific rule). */
const MAP: { label: string; cuad: string[]; ours: { type?: ClauseType; rule?: string } }[] = [
  { label: "Governing law", cuad: ["Governing Law"], ours: { type: "governing_law" } },
  { label: "Limitation of liability", cuad: ["Cap On Liability"], ours: { type: "liability" } },
  { label: "Termination for convenience", cuad: ["Termination For Convenience"], ours: { rule: "termination-for-convenience" } },
  { label: "Renewal", cuad: ["Renewal Term"], ours: { type: "renewal" } },
  { label: "Non-compete", cuad: ["Non-Compete"], ours: { type: "non_compete" } },
  { label: "Non-solicitation", cuad: ["No-Solicit Of Employees", "No-Solicit Of Customers"], ours: { type: "non_solicit" } },
  { label: "Exclusivity", cuad: ["Exclusivity"], ours: { type: "exclusivity" } },
  { label: "Assignment", cuad: ["Anti-Assignment"], ours: { type: "assignment" } },
  { label: "IP / licensing", cuad: ["Ip Ownership Assignment", "License Grant"], ours: { type: "ip" } },
  { label: "Liquidated damages (rule)", cuad: ["Liquidated Damages"], ours: { rule: "liquidated-damages" } },
];

const [path, testPath] = process.argv.slice(2);
if (!path || !testPath) throw new Error("Usage: npx tsx scripts/eval-cuad.ts CUADv1.json test.json");
const squad = JSON.parse(readFileSync(path, "utf8")) as Squad;
const testTitles = new Set((JSON.parse(readFileSync(testPath, "utf8")) as Squad).data.map((d) => d.title));

function evaluate(docs: Squad["data"]) {
  const counts = MAP.map(() => ({ tp: 0, fp: 0, fn: 0, tn: 0 }));
  let ms = 0;
  for (const doc of docs) {
    const p = doc.paragraphs[0]!;
    const labelled = new Set(p.qas.filter((q) => q.answers.length > 0).map((q) => q.id.split("__").pop()!));
    const t0 = performance.now();
    const a = analyze(p.context, "neutral");
    ms += performance.now() - t0;
    const present = new Set(a.coverage.filter((c) => c.present).map((c) => c.type));
    const rules = new Set(a.findings.map((f) => f.rule));
    MAP.forEach((m, i) => {
      const truth = m.cuad.some((c) => labelled.has(c));
      const pred = m.ours.type ? present.has(m.ours.type) : rules.has(m.ours.rule!);
      const c = counts[i]!;
      if (truth && pred) c.tp++; else if (!truth && pred) c.fp++; else if (truth && !pred) c.fn++; else c.tn++;
    });
  }
  const rows = MAP.map((m, i) => {
    const { tp, fp, fn } = counts[i]!;
    const precision = tp + fp ? tp / (tp + fp) : 0, recall = tp + fn ? tp / (tp + fn) : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    return { label: m.label, support: tp + fn, precision, recall, f1 };
  });
  const macro = (k: "precision" | "recall" | "f1") => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  return { contracts: docs.length, avgMs: ms / docs.length, macro: { precision: macro("precision"), recall: macro("recall"), f1: macro("f1") }, rows };
}

const dev = evaluate(squad.data.filter((d) => !testTitles.has(d.title)));
const test = evaluate(squad.data.filter((d) => testTitles.has(d.title)));
writeFileSync("docs/cuad-results.json", JSON.stringify({ dataset: "CUAD v1", dev, test }, null, 2));

const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
for (const [name, r] of [["Development (tuned on)", dev], ["Held-out test", test]] as const) {
  console.log(`\n### ${name}: ${r.contracts} contracts, ${r.avgMs.toFixed(1)} ms per contract\n`);
  console.log("| Clause | Contracts with it | Precision | Recall | F1 |\n|---|---:|---:|---:|---:|");
  for (const x of r.rows) console.log(`| ${x.label} | ${x.support} | ${pc(x.precision)} | ${pc(x.recall)} | ${pc(x.f1)} |`);
  console.log(`| **Macro average** | | **${pc(r.macro.precision)}** | **${pc(r.macro.recall)}** | **${pc(r.macro.f1)}** |`);
}
