import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

// Optional AI second opinion (Claude, or the free tiers of Gemini or Groq). The model must quote the contract for
// every point it makes, and the server drops any point whose quote does not
// appear verbatim in the document, so nothing unverifiable reaches the user.

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_CHARS = 60_000;
const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GROQ_KEY = process.env.GROQ_API_KEY;
/** First configured provider wins: Anthropic, then the free tiers of Gemini and Groq. */
const PROVIDER = client ? "anthropic" : GEMINI_KEY ? "gemini" : GROQ_KEY ? "groq" : null;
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
  return NextResponse.json({ enabled: Boolean(PROVIDER), provider: PROVIDER });
}

type Review = { summary: string; points: Point[]; model: string };

class ProviderError extends Error {
  constructor(public status: number) { super(`provider ${status}`); }
}

/** Free-tier models get overloaded; try the configured model, then lighter ones. */
const GEMINI_MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"].filter(Boolean) as string[])];

async function viaGemini(user: string): Promise<Review> {
  let last: ProviderError | null = null;
  for (const model of GEMINI_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: SCHEMA,
          temperature: 0.2,
          // 2.5 models think by default; a review of quoted clauses does not need it.
          ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    // Busy or unavailable for this key: try the next model, remembering a "busy" error over "not found".
    if ([404, 429, 500, 503].includes(res.status)) { if (!last || res.status !== 404) last = new ProviderError(res.status); continue; }
    if (!res.ok) throw new ProviderError(res.status);
    const j = await res.json();
    const text = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    if (!text) { last = new ProviderError(502); continue; }
    return { ...(JSON.parse(text) as Omit<Review, "model">), model };
  }
  throw last ?? new ProviderError(503);
}

async function viaGroq(user: string): Promise<Review> {
  const model = process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_KEY}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `${SYSTEM}\n\nRespond with a JSON object of this shape: {"summary": string, "points": [{"title", "severity", "quote", "why", "ask"}]}.` },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new ProviderError(res.status);
  const j = await res.json();
  return { ...(JSON.parse(j?.choices?.[0]?.message?.content ?? "{}") as Omit<Review, "model">), model };
}


async function viaAnthropic(user: string): Promise<Review | "refusal"> {
  const response = await client!.beta.messages.create({
    model: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: user }],
  } as unknown as Anthropic.Beta.MessageCreateParamsNonStreaming);
  if (response.stop_reason === "refusal") return "refusal";
  const raw = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return { ...(JSON.parse(raw) as Omit<Review, "model">), model: response.model };
}

export async function POST(req: NextRequest) {
  if (!PROVIDER) return NextResponse.json({ error: "AI review is not configured on this deployment." }, { status: 503 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return NextResponse.json({ error: "Limit reached: 10 AI reviews per hour." }, { status: 429 });

  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text : "";
  const perspective = body?.perspective === "vendor" ? "the provider / employer" : body?.perspective === "neutral" ? "neither party (neutral review)" : "the customer / individual";
  if (text.trim().length < 200) return NextResponse.json({ error: "Paste or upload a contract first." }, { status: 400 });
  if (text.length > MAX_CHARS) return NextResponse.json({ error: `AI review supports up to ${MAX_CHARS.toLocaleString()} characters; this document is longer.` }, { status: 413 });

  const user = `I am ${perspective}.\n\n<contract>\n${text}\n</contract>`;
  try {
    const review = PROVIDER === "anthropic" ? await viaAnthropic(user) : PROVIDER === "gemini" ? await viaGemini(user) : await viaGroq(user);
    if (review === "refusal") return NextResponse.json({ error: "The model declined to review this document." }, { status: 422 });
    const points = Array.isArray(review.points) ? review.points : [];
    const haystack = squash(text);
    const verified = points.filter((p) => typeof p?.quote === "string" && p.quote.length > 0 && haystack.includes(squash(p.quote)));
    return NextResponse.json({
      summary: String(review.summary ?? ""),
      points: verified,
      dropped: points.length - verified.length,
      model: review.model,
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "The AI service is busy. Try again in a minute." }, { status: 429 });
    if (err instanceof Anthropic.APIError) return NextResponse.json({ error: `AI service error (${err.status}).` }, { status: 502 });
    if (err instanceof ProviderError) {
      const busy = err.status === 429 || err.status === 503;
      return NextResponse.json({ error: busy ? "The free AI tier is busy right now. Try again in a minute." : `AI service error (${err.status}).` }, { status: busy ? 503 : 502 });
    }
    if (err instanceof Error && err.name === "TimeoutError") return NextResponse.json({ error: "The AI took too long to answer. Try again." }, { status: 504 });
    if (err instanceof SyntaxError) return NextResponse.json({ error: "The AI returned an unreadable answer. Try again." }, { status: 502 });
    return NextResponse.json({ error: "AI review failed." }, { status: 500 });
  }
}
