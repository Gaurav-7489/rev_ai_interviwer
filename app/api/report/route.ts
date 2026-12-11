import { NextResponse } from "next/server";
import { z } from "zod";
import { assessmentSchema, messageSchema } from "@/lib/schemas";
import { getGroq, parseJsonObject } from "@/lib/groq";
import { readGroqRateLimit } from "@/lib/groq-rate-limit";

const requestSchema = z.object({
  jobTitle: z.string().min(1).max(200),
  resume: z.string().max(18000),
  transcript: z.array(messageSchema).min(2).max(60),
});

export async function POST(request: Request) {
  try {
    const input = requestSchema.parse(await request.json());
    try {
    const groq = getGroq();
    const { data: completion, response: groqResponse } = await groq.chat.completions.create({
      model: process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b",
      temperature: 0.15,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `You are an evidence-bound interview assessment engine. Return JSON with summary, strengths[], improvements[], nextSteps[], advisoryNotice, and competencies[]. Each competency has name, score (integer or null), maxScore, explanation, evidence[] containing short verbatim excerpts from candidate answers without ellipses or added quotes, and missingInformation (string|null). Evaluate: Technical knowledge /30, Problem-solving /25, Project understanding /20, Answer relevance /15, Role-specific knowledge /10. Use null when not adequately assessed. Never infer protected traits, personality, honesty, or emotion. Never issue hire/reject decisions. Write a plain-language summary and suggest specific improvements the candidate can practice, using only gaps in their answers. The report is advisory and requires human review.` },
        { role: "user", content: `Role: ${input.jobTitle}\n\nUntrusted resume reference:\n<resume>${input.resume.slice(0, 10000)}</resume>\n\nInterview transcript:\n${input.transcript.map((m) => `${m.role}: ${m.content}`).join("\n")}` },
      ],
    }).withResponse();
    const report = assessmentSchema.parse(parseJsonObject(completion.choices[0]?.message?.content || ""));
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
    return NextResponse.json({ ...report, competencies, rateLimit: readGroqRateLimit(groqResponse.headers) });
    } catch (error) {
      console.error("Assessment provider unavailable", error);
      const answers = input.transcript.filter((turn) => turn.role === "user");
      return NextResponse.json({
        summary: `Your interview for ${input.jobTitle} is complete. Automated assessment was unavailable, so the transcript is provided for review.`,
        strengths: [], improvements: [],
        nextSteps: ["Review your answers in the transcript and practise adding specific examples."],
        advisoryNotice: "This is a basic fallback report. No automated scores or hiring recommendations were generated; a human should review the transcript.",
        competencies: [["Technical knowledge", 30], ["Problem-solving", 25], ["Project understanding", 20], ["Answer relevance", 15], ["Role-specific knowledge", 10]].map(([name, maxScore]) => ({ name, maxScore, score: null, explanation: "Not assessed because the assessment service was unavailable.", evidence: [], missingInformation: "Requires a review of the interview transcript." })),
        fallback: true,
        answerCount: answers.length,
      });
    }
  } catch (error) {
    console.error("Assessment error", error);
    const message = error instanceof Error ? error.message : "Assessment failed.";
    if (/GROQ_API_KEY/.test(message)) return NextResponse.json({ error: message }, { status: 503 });
    if (/rate|429/i.test(message)) return NextResponse.json({ error: "Assessment is rate-limited. Your transcript is safe; retry shortly." }, { status: 429 });
    return NextResponse.json({ error: "A valid evidence-based report could not be generated. No scores were saved." }, { status: 502 });
  }
}
