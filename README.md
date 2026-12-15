<div align="center">

# ContractIQ

**Find the clauses that quietly cost you, before you sign.**

Contract risk review that runs in your browser. ContractIQ maps every clause, flags 21 kinds of one-sided terms with verbatim evidence, and tells you what to ask for instead.

[**Live demo →**](https://contract-iq-sooty.vercel.app) · [How it works](https://contract-iq-sooty.vercel.app/method)

</div>

![ContractIQ review workspace](docs/review.webp)

## Why it is built this way

Most "AI contract review" tools send your document to a model and show you whatever comes back. For a document you are about to sign, that is the wrong trade-off: you cannot check the reasoning, and the model can describe clauses that are not there.

ContractIQ inverts it:

- **Deterministic core.** A rule engine reads the contract and highlights every finding *in the document itself*, at exact character offsets. The same document always produces the same review.
- **Evidence or nothing.** Each finding carries a verbatim quote, a plain-English explanation and negotiation language. The tests assert that every quote matches the text exactly.
- **Private by default.** PDF, DOCX and TXT files are parsed in the browser (pdf.js, mammoth). The rule engine never sends the document anywhere.
- **AI as a checked second opinion.** With an Anthropic key configured, Claude can review the contract too. Every point must quote the text, and the server discards any point whose quote is not found verbatim, so the model cannot invent clauses.

## What it detects

| | |
|---|---|
| **19 clause types** | term, termination, renewal, payment, liability, indemnity, confidentiality, IP, data protection, warranties, non-compete, non-solicit, exclusivity, assignment, governing law, disputes, force majeure, amendments, parties |
| **21 red-flag rules** | unlimited liability, liability caps under 12 months of fees, indemnities outside the cap, one-sided indemnity, auto-renewal with long notice windows, one-sided termination for convenience, fees payable after termination, net-60+ payment, high late interest, unilateral price or term changes, IP assignment beyond the work, data reuse for training, slow breach notice, long or worldwide non-competes, "as is" disclaimers, class-action and jury waivers, liquidated damages, personal guarantees, short confidentiality |
| **Missing protections** | no limitation of liability, termination, governing law, confidentiality, disputes, payment or term clause |
| **Key terms** | parties, effective date, term, renewal, notice period, payment terms, fees, liability cap, governing law, forum |

Rules **parse the numbers** that decide severity: notice days, cap length in months, non-compete duration and geography, payment days and breach-notification hours. Each rule also records **which side it hurts**. Switch between "customer" and "provider" and the score re-weights, because an auto-renewal is a risk for one party and a feature for the other.

## Architecture

```
lib/engine/
  segment.ts    numbered-heading segmentation with exact character offsets
  taxonomy.ts   weighted phrase patterns for 19 clause types, heading-boosted, saturating confidence
  rules.ts      21 red-flag detectors with number parsing and perspective-aware severity
  terms.ts      key-term extraction, each value tied to its source sentence
  analyze.ts    orchestration, missing-clause findings, 0-10 saturating risk score
lib/extract.ts  in-browser PDF/DOCX/TXT text extraction
app/api/review  optional Claude review with quote verification and per-IP rate limiting
```

Next.js 16 and TypeScript, with no database, queue or storage. Analysis of a typical contract takes a few milliseconds.

## Tested on labelled contracts

Three sample contracts double as fixtures: a provider-friendly SaaS agreement, a balanced mutual NDA, and a company-friendly consulting agreement. The suite checks that every expected rule fires, that rules which should stay quiet do, that every quote matches its character range exactly, and that the balanced NDA scores far below the one-sided SaaS agreement.

```bash
npm install
npm test        # engine tests
npm run dev     # http://localhost:3000
```

To enable the AI review, set `ANTHROPIC_API_KEY` (and optionally `CLAUDE_MODEL`, default `claude-opus-5-5`).

## Deploy

Import the repository in Vercel; it is a standard Next.js app with no extra configuration. Add `ANTHROPIC_API_KEY` in the project settings if you want the AI review.

## Limits

- Pattern rules catch common drafting, not every wording. A clean result is not a guarantee.
- Scanned PDFs need OCR first.
- Decision support, not legal advice.

## History

v1 was a FastAPI, PostgreSQL, Redis and GPT-4o pipeline that needed five external services to run. v2 replaces it with a deterministic, browser-side engine and a verified AI layer. The v1 code is in the git history.

## License

MIT
