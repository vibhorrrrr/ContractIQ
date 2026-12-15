// Clause taxonomy: each type is recognised by weighted phrase patterns. A
// heading match counts more than a body match, and confidence saturates so a
// long clause does not out-score a short, precise one.

import type { ClauseType, Section } from "./types";

type Pattern = [RegExp, number];

export const LABELS: Record<ClauseType, string> = {
  parties: "Parties",
  term: "Term",
  termination: "Termination",
  renewal: "Renewal",
  payment: "Payment",
  liability: "Limitation of liability",
  indemnification: "Indemnification",
  confidentiality: "Confidentiality",
  ip: "Intellectual property",
  data_protection: "Data protection",
  warranty: "Warranties",
  non_compete: "Non-compete",
  non_solicit: "Non-solicitation",
  exclusivity: "Exclusivity",
  assignment: "Assignment",
  governing_law: "Governing law",
  dispute_resolution: "Disputes",
  force_majeure: "Force majeure",
  amendment: "Amendments",
};

/** Clause types most agreements should contain; absence is itself a finding. */
/** Payment is not expected: NDAs and DPAs legitimately have none. */
export const EXPECTED: ClauseType[] = ["term", "termination", "liability", "confidentiality", "governing_law", "dispute_resolution"];

export const PATTERNS: Record<ClauseType, Pattern[]> = {
  parties: [[/\b(by and between|entered into by|the parties|hereinafter)\b/i, 2]],
  term: [[/\b(term of (this|the) (agreement|lease)|initial term|shall commence)\b/i, 2.5], [/\bterm\b/i, 0.5]],
  termination: [[/\bterminat(e|es|ed|ion)\b/i, 2], [/\b(for convenience|material breach|cure period)\b/i, 1.5]],
  renewal: [[/\b(automatically renew|auto-?renew|renewal term|successive)\b/i, 3], [/\b(renew(al|s|ed)?|extend(ed)? for (an )?additional)\b/i, 2]],
  payment: [[/\b(fees?|invoice[sd]?|payment|net \d+|late (fee|charge)|interest|rent)\b/i, 1.2], [/\b(payable|compensation|salary)\b/i, 1]],
  liability: [[/\blimitation of liability|liability (shall|will) not exceed|(aggregate|total|maximum|cumulative) liability|in no event shall[^.]{0,80}\bliable\b/i, 3], [/\b(consequential|indirect|incidental|punitive) damages\b/i, 2], [/\bliab(le|ility)\b/i, 0.8]],
  indemnification: [[/\bindemnif(y|ies|ication)|hold harmless\b/i, 3], [/\bdefend\b/i, 0.8]],
  confidentiality: [[/\bconfidential(ity)?\b/i, 2], [/\b(non-disclosure|proprietary information|trade secrets?)\b/i, 1.5]],
  ip: [[/\bintellectual property|work made for hire|assigns? (all )?right, title and interest\b/i, 3], [/\b(copyright|patent|trademark|license|licence)\b/i, 1]],
  data_protection: [[/\b(personal data|GDPR|data protection|data processing|privacy|security (breach|incident)|sub-?processor|customer data)\b/i, 2]],
  warranty: [[/\bwarrant(y|ies|s)\b/i, 2], [/\b(as is|merchantability|fitness for a particular purpose)\b/i, 2]],
  non_compete: [[/\bnon-?compet(e|ition)|shall not (directly or indirectly )?(engage|compete)\b/i, 3], [/\b(not|refrain from)[^.]{0,100}\b(compete|competing|competitive (product|business)|competitor)/i, 2.5]],
  non_solicit: [[/\bnon-?solicit(ation)?|shall not (directly or indirectly )?solicit\b/i, 3], [/\bnot[^.]{0,80}\b(solicit|hire|recruit|employ)\b[^.]{0,60}\b(employees?|personnel|staff|customers?)\b/i, 3]],
  exclusivity: [[/\b(?<!non-)exclusiv(e|ity)\b(?! (jurisdiction|venue|remedy|forum|right to|courts?))(?![^.]{0,20}\b(licen[cs]e|jurisdiction))/i, 2], [/\b(sole (provider|supplier|source|distributor)|exclusively (from|through|with))\b/i, 2.5]],
  assignment: [[/\b(may not|shall not|cannot|will not)[^.]{0,40}\b(assign|transfer)\b|\bassign[^.]{0,120}without[^.]{0,60}consent/i, 3], [/\b(change of control|successors and assigns)\b/i, 1.5]],
  governing_law: [[/\bgoverning law|(governed by|construed (in accordance with|under)|interpreted (in accordance with|under))[^.]{0,80}\blaws? of\b/i, 3]],
  dispute_resolution: [[/\b(arbitration|arbitrator|jurisdiction|venue|courts? of|disputes?)\b/i, 1.5], [/\bwaive[sd]? (any |its |their )?right to (a )?(jury|trial)|class action\b/i, 2]],
  force_majeure: [[/\bforce majeure|acts? of god\b/i, 3]],
  amendment: [[/\b(amend(ment)?|modif(y|ication)) (of )?this agreement|changes to this agreement\b/i, 3], [/\bat (its|any) (sole )?discretion\b.*\b(change|update|modify)\b/i, 1.5]],
};

export function classify(section: Section): Section["types"] {
  const scores: { type: ClauseType; confidence: number }[] = [];
  for (const [type, pats] of Object.entries(PATTERNS) as [ClauseType, Pattern[]][]) {
    let s = 0;
    for (const [re, w] of pats) {
      if (re.test(section.heading)) s += w * 2;
      const hits = section.text.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))?.length ?? 0;
      s += Math.min(hits, 3) * w;
    }
    const confidence = 1 - Math.exp(-s / 4);
    if (confidence >= 0.55) scores.push({ type, confidence: Math.round(confidence * 100) / 100 });
  }
  return scores.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}
