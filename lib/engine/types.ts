export type ClauseType =
  | "parties"
  | "term"
  | "termination"
  | "renewal"
  | "payment"
  | "liability"
  | "indemnification"
  | "confidentiality"
  | "ip"
  | "data_protection"
  | "warranty"
  | "non_compete"
  | "non_solicit"
  | "exclusivity"
  | "assignment"
  | "governing_law"
  | "dispute_resolution"
  | "force_majeure"
  | "amendment";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

/** Which side of the deal the reader is on. */
export type Perspective = "customer" | "vendor" | "neutral";

export type Span = { start: number; end: number };

export type Section = {
  id: number;
  heading: string;
  number: string | null;
  text: string;
  span: Span;
  types: { type: ClauseType; confidence: number }[];
};

export type Finding = {
  id: string;
  rule: string;
  title: string;
  severity: Severity;
  type: ClauseType;
  /** Plain-English explanation of why it matters. */
  why: string;
  /** What to ask for in negotiation. */
  ask: string;
  /** Verbatim evidence; absent only for "missing clause" findings. */
  quote: string | null;
  span: Span | null;
  sectionId: number | null;
};

export type KeyTerm = { label: string; value: string; quote: string | null; span: Span | null };

export type Analysis = {
  documentChars: number;
  sections: Section[];
  findings: Finding[];
  terms: KeyTerm[];
  coverage: { type: ClauseType; present: boolean; sections: number[] }[];
  score: number; // 0 (benign) .. 10 (dangerous)
  grade: "Low" | "Moderate" | "High" | "Severe";
  perspective: Perspective;
  summary: string[];
  ms: number;
};
