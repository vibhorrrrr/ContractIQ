import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

// Optional second opinion from Claude. The model must quote the contract for
// every point it makes, and the server drops any point whose quote does not
// appear verbatim in the document, so nothing unverifiable reaches the user.

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CHARS = 60_000;
const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
const hits = new Map<string, number[]>();

const SYSTEM = `You are a senior commercial lawyer reviewing a contract for the party described by the user. Use only the contract text provided.

Return:
- "summary": 2-3 plain-English sentences on what this contract means for that party.
- "points": up to 6 issues, most important first. Each has "title" (max 8 words), "severity" (critical, high, medium or low), "quote" (an exact, contiguous excerpt from the contract of 5 to 40 words, copied character for character), "why" (one sentence) and "ask" (one sentence of concrete negotiation language).

Rules: every quote must be copied exactly from the contract. Do not invent clauses, numbers or facts. Do not give a final legal opinion; this is decision support.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "points"],
  properties: {
    summary: { type: "string" },
    points: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "severity", "quote", "why", "ask"],
        properties: {
          title: { type: "string" },
          severity: { type: "string", enum: ["critical", "high", "medium", "low"] },
          quote: { type: "string" },
          why: { type: "string" },
          ask: { type: "string" },
        },
      },
    },
  },
} as const;

type Point = { title: string; severity: string; quote: string; why: string; ask: string };

const squash = (s: string) => s.replace(/\s+/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim().toLowerCase();

function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10;
}

export async function GET() {
  return NextResponse.json({ enabled: Boolean(client) });
}

export async function POST(req: NextRequest) {
  if (!client) return NextResponse.json({ error: "AI review is not configured on this deployment." }, { status: 503 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return NextResponse.json({ error: "Limit reached: 10 AI reviews per hour." }, { status: 429 });

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text : "";
  const perspective = body?.perspective === "vendor" ? "the provider / employer" : body?.perspective === "neutral" ? "neither party (neutral review)" : "the customer / individual";
  if (text.trim().length < 200) return NextResponse.json({ error: "Paste or upload a contract first." }, { status: 400 });
  if (text.length > MAX_CHARS) return NextResponse.json({ error: `AI review supports up to ${MAX_CHARS.toLocaleString()} characters; this document is longer.` }, { status: 413 });

  try {
    const response = await client.beta.messages.create({
      model: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: `I am ${perspective}.\n\n<contract>\n${text}\n</contract>` }],
    } as unknown as Anthropic.Beta.MessageCreateParamsNonStreaming);

    if (response.stop_reason === "refusal") return NextResponse.json({ error: "The model declined to review this document." }, { status: 422 });
    const raw = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const parsed = JSON.parse(raw) as { summary: string; points: Point[] };

    const haystack = squash(text);
    const verified = parsed.points.filter((p) => p.quote && haystack.includes(squash(p.quote)));
    return NextResponse.json({
      summary: parsed.summary,
      points: verified,
      dropped: parsed.points.length - verified.length,
      model: response.model,
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "The AI service is busy. Try again in a minute." }, { status: 429 });
    if (err instanceof Anthropic.APIError) return NextResponse.json({ error: `AI service error (${err.status}).` }, { status: 502 });
    return NextResponse.json({ error: "AI review failed." }, { status: 500 });
  }
}
