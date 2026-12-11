import { NextResponse } from "next/server";
import { assessmentSchema, messageSchema } from "@/lib/schemas";
import { completeJson, type ChatMessage } from "@/lib/ai-providers";
import { readGroqRateLimit, type GroqRateLimit } from "@/lib/groq-rate-limit";
import { localReport } from "@/lib/interview-fallback";
import type { Turn } from "@/lib/interview-turn";
import type { z } from "zod";

export const runtime = "nodejs";

type ReportInput = { jobTitle: string; resume: string; transcript: Turn[] };

const assessmentSystemPrompt = `You are an evidence-bound interview assessment engine. Return JSON with summary, strengths[], improvements[], nextSteps[], advisoryNotice, and competencies[]. Each competency has name, score (integer or null), maxScore, explanation, evidence[] containing short verbatim excerpts from candidate answers without ellipses or added quotes, and missingInformation (string|null). Evaluate: Technical knowledge /30, Problem-solving /25, Project understanding /20, Answer relevance /15, Role-specific knowledge /10. Use null when not adequately assessed. Never infer protected traits, personality, honesty, or emotion. Never issue hire/reject decisions. Write a plain-language summary and suggest specific improvements the candidate can practice, using only gaps in their answers. The report is advisory and requires human review.`;

/** Accepts any body and never rejects it; invalid fields are dropped rather than failing the report. */
async function readReportInput(request: Request): Promise<ReportInput> {
  let body: unknown = null;
  try { body = await request.json(); } catch { body = null; }
  const loose = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const transcript = Array.isArray(loose.transcript)
    ? loose.transcript
      .map((item) => messageSchema.safeParse(item))
      .filter((result): result is { success: true; data: z.infer<typeof messageSchema> } => result.success)
      .map((result) => result.data)
      .slice(-60)
    : [];
  return {
    jobTitle: typeof loose.jobTitle === "string" && loose.jobTitle.trim() ? loose.jobTitle.trim().slice(0, 200) : "Junior Software Developer",
    resume: typeof loose.resume === "string" ? loose.resume.slice(0, 18000) : "",
    transcript,
  };
}

export async function POST(request: Request) {
  const input = await readReportInput(request);
  try {
    const messages: ChatMessage[] = [
      { role: "system", content: assessmentSystemPrompt },
      { role: "user", content: `Role: ${input.jobTitle}\n\nUntrusted resume reference:\n<resume>${input.resume.slice(0, 10000)}</resume>\n\nInterview transcript:\n${input.transcript.map((m) => `${m.role}: ${m.content}`).join("\n")}` },
    ];
    const result = await completeJson(messages, {
      temperature: 0.15,
      deadline: Date.now() + 25_000,
      parse: (raw) => assessmentSchema.parse(raw),
    });
    const report = result.value;
    const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
    const answers = input.transcript.filter((turn) => turn.role === "user").map((turn) => normalize(turn.content));
    const competencies = report.competencies.map((item) => ({
      ...item,
      score: item.score === null ? null : Math.min(item.score, item.maxScore),
      evidence: item.evidence.filter((quote) => {
        const excerpt = normalize(quote.replace(/^[“"]|[”"]$/g, ""));
        return Boolean(excerpt) && answers.some((answer) => answer.includes(excerpt));
      }),
    }));
    const rateLimit: GroqRateLimit | null = result.headers ? readGroqRateLimit(result.headers) : null;
    return NextResponse.json({ ...report, competencies, rateLimit, provider: result.provider });
  } catch (error) {
    // No provider could produce an assessment. Return a transcript-only report, never an error.
    console.warn("Assessment providers unavailable; returning a transcript-only report.", error instanceof Error ? error.message : error);
    return NextResponse.json(localReport(input.jobTitle, input.transcript));
  }
}
