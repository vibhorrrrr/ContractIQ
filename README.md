<div align="center">

# ContractIQ

**Find the clauses that quietly cost you, before you sign.**

Contract risk review that runs in your browser. ContractIQ maps every clause, flags 22 kinds of one-sided terms with verbatim evidence, and tells you what to ask for instead. An **AI assistant** gives a second opinion on demand, and every quote it makes is checked against your contract before you see it.

[**Live demo →**](https://contractiq-vibhor.vercel.app) · [How it works](https://contractiq-vibhor.vercel.app/method)

</div>

![ContractIQ review workspace](docs/review.webp)

## Why it is built this way

Most "AI contract review" tools send your document to a model and show you whatever comes back. For a document you are about to sign, that is the wrong trade-off: you cannot check the reasoning, and the model can describe clauses that are not there.

ContractIQ inverts it:

- **Deterministic core.** A rule engine reads the contract and highlights every finding *in the document itself*, at exact character offsets. The same document always produces the same review.
- **Evidence or nothing.** Each finding carries a verbatim quote, a plain-English explanation and negotiation language. The tests assert that every quote matches the text exactly.
- **Private by default.** PDF, DOCX and TXT files are parsed in the browser (pdf.js, mammoth), and scanned PDFs are read with in-browser OCR (Tesseract.js). The rule engine never sends the document anywhere.
- **AI as a checked second opinion.** The *AI review* tab sends the contract to a language model (Gemini on the free tier, or Claude or Groq when configured) for a plain-English summary and prioritised negotiation points. Every point must quote the text, and the server discards any point whose quote is not found verbatim, so the model cannot invent clauses. The live demo runs on Google Gemini's free tier.

## What it detects

| | |
|---|---|
| **19 clause types** | term, termination, renewal, payment, liability, indemnity, confidentiality, IP, data protection, warranties, non-compete, non-solicit, exclusivity, assignment, governing law, disputes, force majeure, amendments, parties |
| **22 red-flag rules** | unlimited liability, liability caps under 12 months of fees, indemnities outside the cap, one-sided indemnity, auto-renewal with long notice windows, one-sided termination for convenience, fees payable after termination, net-60+ payment, high late interest, unilateral price or term changes, IP assignment beyond the work, data reuse for training, slow breach notice, long or worldwide non-competes, "as is" disclaimers, class-action and jury waivers, liquidated damages, personal guarantees, short confidentiality |
| **Missing protections** | no limitation of liability, termination, governing law, confidentiality, disputes, payment or term clause |
| **Key terms** | parties, effective date, term, renewal, notice period, payment terms, fees, liability cap, governing law, forum |

Rules **parse the numbers** that decide severity: notice days, cap length in months, non-compete duration and geography, payment days and breach-notification hours. Each rule also records **which side it hurts**. Switch between "customer" and "provider" and the score re-weights, because an auto-renewal is a risk for one party and a feature for the other.

## Architecture

![ContractIQ architecture](docs/architecture.svg)

The work is split by trust. Everything that decides a finding runs **in the browser** and is deterministic: text extraction (with OCR for scans), segmentation, clause classification, the red-flag rules and scoring. The **server** is only involved when the user opens the AI review, and it never passes model output straight through: a rate limiter, a provider router with free-tier fallbacks, schema-constrained JSON and a quote verifier sit between the model and the screen.

```
lib/engine/
  segment.ts    numbered-heading segmentation with exact character offsets
  taxonomy.ts   weighted phrase patterns for 19 clause types, heading-boosted, saturating confidence
  rules.ts      22 red-flag detectors with number parsing and perspective-aware severity
  terms.ts      key-term extraction, each value tied to its source sentence
  analyze.ts    orchestration, missing-clause findings, 0-10 saturating risk score
lib/extract.ts  in-browser PDF/DOCX/TXT extraction, Tesseract.js OCR for scans, PDF line unwrapping
app/api/review  AI review: rate limit, provider router (Claude, Gemini, Groq), quote verification
scripts/        CUAD benchmark
```

Next.js 16 and TypeScript, with no database, queue or storage. Analysis of a typical contract takes a few milliseconds.

## Accuracy on real contracts (CUAD)

Clause detection is benchmarked against [CUAD v1](https://www.atticusprojectai.org/cuad) (The Atticus Project, CC BY 4.0): 510 real commercial contracts in which lawyers labelled 41 clause categories. Patterns were tuned only on 408 development contracts; the 102 contracts of CUAD's official test split were held out and evaluated once.

**Held-out test set (102 contracts, ~21 ms per contract):**

| Clause | Contracts with it | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| Governing law | 83 | 98.6% | 88.0% | 93.0% |
| Limitation of liability | 44 | 86.1% | 70.5% | 77.5% |
| Termination for convenience | 29 | 53.3% | 55.2% | 54.2% |
| Renewal | 26 | 77.8% | 80.8% | 79.2% |
| Non-compete | 23 | 76.9% | 87.0% | 81.6% |
| Non-solicitation | 13 | 90.9% | 76.9% | 83.3% |
| Exclusivity | 33 | 90.0% | 54.5% | 67.9% |
| Assignment | 72 | 98.3% | 81.9% | 89.4% |
| IP / licensing | 53 | 81.1% | 81.1% | 81.1% |
| Liquidated damages | 14 | 90.0% | 64.3% | 75.0% |
| **Macro average** | | **84.3%** | **74.0%** | **78.2%** |

Before this benchmark the same engine scored about 62% macro F1; the gains came from patterns learned on the development split, such as "in no event shall … be liable" for liability caps and "may not assign … without consent" for assignment. Termination for convenience is the weakest category: contracts phrase it in many ways, and CUAD labels some notice-based exits that the rules treat as ordinary termination.

Reproduce it:

```bash
# download data.zip from github.com/TheAtticusProject/cuad and unzip CUADv1.json and test.json
npm run eval:cuad -- path/to/CUADv1.json path/to/test.json
```

## Tested on labelled contracts

Three sample contracts double as fixtures: a provider-friendly SaaS agreement, a balanced mutual NDA, and a company-friendly consulting agreement. The suite checks that every expected rule fires, that rules which should stay quiet do, that every quote matches its character range exactly, and that the balanced NDA scores far below the one-sided SaaS agreement.

```bash
npm install
npm test        # engine tests
npm run dev     # http://localhost:3000
```

To enable the AI review, set one of these (the first one found is used):

| Variable | Provider | Cost |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude (`CLAUDE_MODEL`, default `claude-opus-5-5`) | Paid |
| `GEMINI_API_KEY` | Google Gemini (`GEMINI_MODEL`, default `gemini-2.5-flash`, falling back to Flash-Lite models when busy) | Free tier |
| `GROQ_API_KEY` | Groq (`GROQ_MODEL`, default `llama-3.3-70b-versatile`) | Free tier |

Whichever model is used, every point must quote the contract and unverifiable quotes are discarded.

## Deploy

Import the repository in Vercel; it is a standard Next.js app with no extra configuration. For the AI review, add `GEMINI_API_KEY` (free at aistudio.google.com), `GROQ_API_KEY` or `ANTHROPIC_API_KEY` in the project settings.

## Limits

- Pattern rules catch common drafting, not every wording. A clean result is not a guarantee.
- Scanned PDFs need OCR first.
- Decision support, not legal advice.

## History

v1 was a FastAPI, PostgreSQL, Redis and GPT-4o pipeline that needed five external services to run. v2 replaces it with a deterministic, browser-side engine and a verified AI layer. The v1 code is in the git history.

## License

MIT
