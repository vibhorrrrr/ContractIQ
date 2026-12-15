// Red-flag detectors. Each rule finds verbatim evidence in the text, may parse
// numbers out of it (notice days, cap months, non-compete length), and states
// which side of the deal it hurts, so the same contract reads differently for
// a customer and a vendor.

import type { ClauseType, Finding, Perspective, Severity, Span } from "./types";

type Harms = "customer" | "vendor" | "both";
type Hit = { severity: Severity; quote: string; span: Span; detail?: string };
export type Rule = {
  id: string;
  type: ClauseType;
  title: string;
  harms: Harms;
  why: string;
  ask: string;
  detect: (text: string) => Hit[];
};

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20, "twenty-four": 24, thirty: 30,
  "thirty-six": 36, "forty-five": 45, "forty-eight": 48, sixty: 60, seventy: 70, "seventy-two": 72, ninety: 90, "one hundred twenty": 120,
};

export function toNumber(s: string): number | null {
  const t = s.toLowerCase().trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return WORDS[t] ?? null;
}

const NUM = String.raw`(\d+|one hundred twenty|seventy-two|forty-eight|forty-five|thirty-six|twenty-four|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|eighteen|twenty|thirty|sixty|seventy|ninety)(?:\s*\(\d+\))?`;

/** Expand a match to its sentence, returning the verbatim quote and absolute span. */
export function sentenceAt(text: string, index: number, length: number): { quote: string; span: Span } {
  let start = index, end = index + length;
  const lineBreakIsBoundary = (i: number) => {
    // A newline ends a sentence when the previous line is a heading or ends with punctuation;
    // otherwise it is just a wrapped line (common in PDF text).
    const prev = text.slice(text.lastIndexOf("\n", i - 2) + 1, i - 1).trim();
    return prev.length === 0 || /[.:;]$/.test(prev) || prev.length < 60;
  };
  while (start > 0 && index - start < 400) {
    if (/[.;]\s/.test(text.slice(start - 2, start))) break;
    if (text[start - 1] === "\n" && lineBreakIsBoundary(start)) break;
    start--;
  }
  while (end < text.length && !/[.;]/.test(text[end - 1] ?? "") && end - index < 500) end++;
  while (/\s/.test(text[start] ?? "") && start < end) start++;
  return { quote: text.slice(start, end).trim(), span: { start, end } };
}

function find(text: string, re: RegExp, severity: Severity | ((m: RegExpExecArray) => Severity | null)): Hit[] {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  const out: Hit[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text))) {
    const sev = typeof severity === "function" ? severity(m) : severity;
    if (sev) out.push({ severity: sev, ...sentenceAt(text, m.index, m[0].length) });
    if (out.length >= 3) break;
  }
  return out;
}

const SELLER = String.raw`(Provider|Vendor|Supplier|Licensor|Company|Contractor|Consultant|Service Provider|Landlord|Lessor)`;
const BUYER = String.raw`(Customer|Client|Licensee|Subscriber|Buyer|Recipient|Employee|User|Tenant|Lessee)`;
const has = (text: string, re: RegExp) => re.test(text);

export const RULES: Rule[] = [
  {
    id: "unlimited-liability", type: "liability", harms: "both", title: "Unlimited liability",
    why: "Exposure has no ceiling: a single claim can exceed the value of the whole contract.",
    ask: "Cap aggregate liability at 12 months of fees, with carve-outs only for fraud and wilful misconduct.",
    detect: (t) => find(t, /unlimited liability|liability (shall|will) not be limited|without limit(ation)? as to amount/i, "critical"),
  },
  {
    id: "low-liability-cap", type: "liability", harms: "customer", title: "Liability cap is very low",
    why: "The provider's maximum exposure is a few months of fees, which may not cover a serious outage or data loss.",
    ask: "Raise the cap to at least the fees paid in the prior 12 months, with a higher super-cap for data breaches.",
    detect: (t) => find(t, new RegExp(String.raw`(liability|liable)[^.]{0,200}(not exceed|limited to)[^.]{0,160}?${NUM}\s*months?`, "i"), (m) => {
      const n = toNumber(m[3]);
      return n == null ? null : n <= 3 ? "high" : n < 12 ? "medium" : null;
    }),
  },
  {
    id: "uncapped-indemnity", type: "indemnification", harms: "both", title: "Indemnity sits outside the liability cap",
    why: "Indemnities that escape the cap re-create unlimited exposure through the back door.",
    ask: "Bring indemnities under the cap, or set a separate, defined super-cap.",
    detect: (t) => find(t, /indemnif[^.]{0,250}(not be subject to|shall not apply|regardless of|notwithstanding)[^.]{0,80}(limitation|cap|section)/i, "high"),
  },
  {
    id: "one-sided-indemnity", type: "indemnification", harms: "customer", title: "Only the customer gives an indemnity",
    why: "You protect the provider against third-party claims, but nothing protects you if their product infringes or leaks data.",
    ask: "Make indemnities mutual, at minimum covering IP infringement and data breaches caused by the provider.",
    detect: (t) => {
      const buyer = new RegExp(String.raw`${BUYER} (shall|will|agrees to) (defend, )?(indemnify|hold harmless)`, "i");
      const seller = new RegExp(String.raw`${SELLER} (shall|will|agrees to) (defend, )?(indemnify|hold harmless)`, "i");
      return has(t, buyer) && !has(t, seller) ? find(t, buyer, "high") : [];
    },
  },
  {
    id: "auto-renewal", type: "renewal", harms: "customer", title: "Automatic renewal",
    why: "The contract rolls over unless someone remembers to cancel within the notice window.",
    ask: "Ask for renewal by mutual written agreement, or a 30-day notice window with a reminder obligation.",
    detect: (t) => find(t, /automatically renew|auto-?renew|renew(s|ed)? automatically/i, (m) => {
      const window = t.slice(m.index, m.index + 500).match(new RegExp(String.raw`${NUM}\s*days[^.]{0,60}(prior to|before)`, "i"));
      const days = window ? toNumber(window[1]) : null;
      return days != null && days >= 60 ? "high" : "medium";
    }),
  },
  {
    id: "termination-convenience-one-sided", type: "termination", harms: "customer", title: "Only the provider can walk away",
    why: "The provider may terminate for convenience while you are locked in for the full term.",
    ask: "Get a matching right to terminate for convenience on the same notice, or a pro-rata refund if they terminate.",
    detect: (t) => {
      const seller = new RegExp(String.raw`${SELLER} may terminate[^.]{0,120}(for convenience|for any reason|without cause|at any time)`, "i");
      const buyer = new RegExp(String.raw`${BUYER} may terminate[^.]{0,120}(for convenience|for any reason|without cause|at any time)`, "i");
      return has(t, seller) && !has(t, buyer) ? find(t, seller, "high") : [];
    },
  },
  {
    id: "termination-for-convenience", type: "termination", harms: "both", title: "Termination for convenience",
    why: "A party can end the agreement without cause. Check who holds this right and how much notice applies.",
    ask: "Make the right mutual, with at least 30 days' notice and a refund of prepaid fees.",
    detect: (t) => [
      ...find(t, /terminat\w*[^.]{0,160}(for convenience|without cause|for any reason|for no reason|at will)/i, "info"),
      // "may terminate this Agreement at any time on 30 days' notice" with no breach trigger.
      ...find(t, /may terminate (this agreement|the agreement|this contract)?[^.]{0,40}(at any time )?(upon|on|by giving|with)[^.]{0,30}(days|months)'?\s*(prior )?(written )?notice/i, (m) => {
        const sentence = sentenceAt(t, m.index, m[0].length).quote;
        return /breach|default|insolven|bankrupt|fails? to|failure|violat/i.test(sentence) ? null : "info";
      }),
    ],
  },
  {
    id: "no-refund-on-termination", type: "termination", harms: "customer", title: "Fees stay payable after termination",
    why: "Even if you terminate, the remaining fees for the whole term fall due.",
    ask: "Limit post-termination fees to services actually delivered; refund prepaid fees on the provider's breach.",
    detect: (t) => find(t, /(non-refundable|no refunds?|remaining fees[^.]{0,80}(due|payable)|accelerat\w+[^.]{0,60}(fees|payments))/i, "high"),
  },
  {
    id: "long-payment-terms", type: "payment", harms: "vendor", title: "Long payment terms",
    why: "Waiting this long for payment strains cash flow and shifts financing cost onto the provider.",
    ask: "Net 30 from invoice, with interest on late payment.",
    detect: (t) => find(t, new RegExp(String.raw`net\s*(\d+)|within\s*${NUM}\s*days (of|after|from) (receipt of )?(the |an |each )?(invoice|receipt)`, "i"), (m) => {
      const d = toNumber(m[1] ?? m[2] ?? "");
      return d == null ? null : d > 60 ? "high" : d > 45 ? "medium" : null;
    }),
  },
  {
    id: "high-late-interest", type: "payment", harms: "customer", title: "High late-payment interest",
    why: "Monthly interest at this rate compounds to well above commercial borrowing costs.",
    ask: "Cap late interest at 1% per month or the statutory rate, and only after written notice.",
    detect: (t) => find(t, /(\d+(?:\.\d+)?)\s*%\s*(per month|monthly)/i, (m) => (Number(m[1]) >= 1.5 ? "medium" : null)),
  },
  {
    id: "unilateral-price-change", type: "payment", harms: "customer", title: "Provider can raise prices on its own",
    why: "Fees can change mid-term without your agreement.",
    ask: "Fix prices for the term; allow increases only at renewal, capped at CPI or 5%.",
    detect: (t) => find(t, /(may|reserves the right to)[^.]{0,30}(increase|change|adjust|modify)[^.]{0,20}(the )?(fees|prices|pricing|rates|rent)/i, "high"),
  },
  {
    id: "unilateral-amendment", type: "amendment", harms: "customer", title: "Terms can change without your consent",
    why: "The other side can rewrite the agreement, and continued use counts as acceptance.",
    ask: "Amendments only in writing signed by both parties.",
    detect: (t) => find(t, /(may|reserves the right to)[^.]{0,40}(modify|amend|update|change)[^.]{0,20}(this agreement|these terms|the terms)/i, "high"),
  },
  {
    id: "broad-ip-assignment", type: "ip", harms: "customer", title: "IP assignment reaches beyond the work",
    why: "The assignment covers inventions made outside the engagement or before it, not just the deliverables.",
    ask: "Limit assignment to deliverables created for this agreement; list pre-existing IP that you keep.",
    detect: (t) => find(t, /(assign|assigns|hereby assign)[^.]{0,200}(whether or not|outside (of )?(working|business) hours|pre-?existing|prior to the effective date|during or after)/i, "high"),
  },
  {
    id: "data-use-rights", type: "data_protection", harms: "customer", title: "Provider may reuse your data",
    why: "Your data can be used for the provider's own purposes, such as product improvement or model training.",
    ask: "Restrict use of customer data to providing the service; allow only aggregated, de-identified statistics.",
    detect: (t) => find(t, /(use|exploit|analy[sz]e)[^.]{0,80}(customer data|client data|your data|user data)[^.]{0,120}(any purpose|commercial|improve|train|develop)/i, "high"),
  },
  {
    id: "slow-breach-notice", type: "data_protection", harms: "customer", title: "Slow breach notification",
    why: "Notice later than 72 hours can put you in breach of GDPR and similar laws.",
    ask: "Notification without undue delay and in any case within 48 hours of discovery.",
    detect: (t) => find(t, new RegExp(String.raw`notif\w*[^.]{0,120}(breach|security incident)[^.]{0,120}?${NUM}\s*(days|business days|hours)`, "i"), (m) => {
      const n = toNumber(m[2]);
      if (n == null) return null;
      const hours = /hour/i.test(m[3]) ? n : n * 24;
      return hours > 72 ? "medium" : null;
    }),
  },
  {
    id: "long-non-compete", type: "non_compete", harms: "customer", title: "Long or broad non-compete",
    why: "A long or worldwide restriction can block your next job or deal; courts may not enforce it, but it still deters.",
    ask: "No more than 6–12 months, limited to direct competitors in the markets you actually worked in.",
    detect: (t) => find(t, new RegExp(String.raw`(non-?compet\w*|shall not[^.]{0,40}(engage|compete))[^.]{0,260}?${NUM}\s*(months|years)`, "i"), (m) => {
      const n = toNumber(m[3]);
      if (n == null) return null;
      const months = /year/i.test(m[4]) ? n * 12 : n;
      const worldwide = /worldwide|anywhere in the world|globally/i.test(t.slice(m.index, m.index + 600));
      return months > 12 || worldwide ? "high" : months > 6 ? "medium" : "low";
    }),
  },
  {
    id: "as-is", type: "warranty", harms: "customer", title: "Service provided \"as is\"",
    why: "All warranties are disclaimed, so there is no contractual promise the service will work.",
    ask: "A warranty that the service performs materially as documented, with a fix-or-refund remedy and an SLA.",
    detect: (t) => find(t, /"?as is"?|as available|disclaims? all warranties/i, "medium"),
  },
  {
    id: "jury-waiver", type: "dispute_resolution", harms: "both", title: "Jury trial waived",
    why: "Disputes go to a judge or arbitrator only.",
    ask: "Acceptable in many commercial deals; make sure it is mutual.",
    detect: (t) => find(t, /waive[sd]?[^.]{0,40}(jury|trial by jury)/i, "low"),
  },
  {
    id: "class-waiver", type: "dispute_resolution", harms: "customer", title: "Class-action waiver",
    why: "You cannot join others with the same claim, which makes small claims uneconomic to pursue.",
    ask: "Remove the waiver, or keep it only with low-cost arbitration paid by the provider.",
    detect: (t) => find(t, /class (action|arbitration)|representative (action|proceeding)/i, "medium"),
  },
  {
    id: "liquidated-damages", type: "liability", harms: "both", title: "Liquidated damages",
    why: "A pre-set amount is payable on breach regardless of the actual loss.",
    ask: "Make sure the amount is a genuine pre-estimate of loss and is the sole remedy for that breach.",
    detect: (t) => find(t, /liquidated damages|(early )?termination (fee|charge|payment)|as a penalty/i, "medium"),
  },
  {
    id: "personal-guarantee", type: "liability", harms: "customer", title: "Personal guarantee",
    why: "An individual becomes personally liable for the company's obligations.",
    ask: "Remove it; if unavoidable, cap it and give it an expiry date.",
    detect: (t) => find(t, /personal(ly)? guarant/i, "critical"),
  },
  {
    id: "short-confidentiality", type: "confidentiality", harms: "both", title: "Confidentiality ends quickly",
    why: "Protection lapses after a short period, which is too short for trade secrets or long-lived data.",
    ask: "At least 3–5 years, and indefinitely for trade secrets and personal data.",
    detect: (t) => find(t, new RegExp(String.raw`confidential\w*[^.]{0,200}?(period of|for)\s*${NUM}\s*(months|years?)`, "i"), (m) => {
      const n = toNumber(m[2]);
      if (n == null) return null;
      const years = /month/i.test(m[3]) ? n / 12 : n;
      return years < 2 ? "medium" : null;
    }),
  },
];

const RANK: Severity[] = ["info", "low", "medium", "high", "critical"];

/** Downgrade findings that hurt the *other* side, so the reader sees their own risk first. */
export function applyPerspective(sev: Severity, harms: Harms, p: Perspective): Severity {
  if (p === "neutral" || harms === "both" || harms === p) return sev;
  return RANK[Math.max(0, RANK.indexOf(sev) - 2)];
}

export function runRules(text: string, p: Perspective, sectionOf: (offset: number) => number | null): Finding[] {
  const out: Finding[] = [];
  for (const r of RULES) {
    const seen = new Set<number | null>();
    for (const [k, h] of r.detect(text).entries()) {
      // One finding per rule per section: repeated wording is one issue.
      const sec = sectionOf(h.span.start);
      if (seen.has(sec)) continue;
      seen.add(sec);
      out.push({
        id: `${r.id}-${k}`, rule: r.id, title: r.title, type: r.type, why: r.why, ask: r.ask,
        severity: applyPerspective(h.severity, r.harms, p),
        quote: h.quote, span: h.span, sectionId: sec,
      });
    }
  }
  return out;
}
