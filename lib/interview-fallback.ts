import { repeatsEarlierQuestion, turnPlan, wantsRepeat, type Turn } from "@/lib/interview-turn";

// Pure helpers shared by the server routes and the browser. They never call a provider,
// so an interview can always continue even when every AI service is unavailable.

export const fallbackQuestions = [
  "Hello, I’m Maya. Tell me about your background and what interests you about this role?",
  "What was your contribution to a project you worked on?",
  "What was a difficult decision you made on a project?",
  "How would you test a change before releasing it?",
  "How would you investigate an API response that is slower than expected?",
  "How do you approach learning an unfamiliar technology?",
  "A bug only happens on one device. What would you check first?",
  "Tell me about a time you changed your approach after feedback?",
  "What would you like to know about the role?",
];

export const closingLine = "That covers my questions. Thanks for your time.";

export type InterviewStage = "BACKGROUND" | "RESUME" | "PROJECTS" | "TECHNICAL" | "PROBLEM_SOLVING" | "BEHAVIORAL" | "CANDIDATE_QUESTIONS" | "CONCLUSION";

export type LocalInterviewReply = {
  spokenResponse: string;
  stage: InterviewStage;
  shouldEnd: boolean;
  interestLevel: number;
};

/** The next scripted question for a turn, used when no AI reply is available. */
export function localInterviewReply(history: Turn[], elapsedSeconds: number, currentInterest: number): LocalInterviewReply {
  const plan = turnPlan(history, elapsedSeconds);
  const last = [...history].reverse().find((turn) => turn.role === "user")?.content;
  const previous = [...history].reverse().find((turn) => turn.role === "assistant")?.content;
  // A candidate who asks for a repeat hears the previous question again instead of moving on.
  const repeat = wantsRepeat(last) ? previous : undefined;
  const question = repeat ?? fallbackQuestions.find((candidate) => !repeatsEarlierQuestion(candidate, history));
  const end = !repeat && (plan.final || !question);
  if (end || !question) {
    return { spokenResponse: closingLine, stage: "CONCLUSION", shouldEnd: true, interestLevel: currentInterest };
  }
  return { spokenResponse: question, stage: plan.stage, shouldEnd: false, interestLevel: currentInterest };
}

export type LocalCompetency = {
  name: string;
  maxScore: number;
  score: null;
  explanation: string;
  evidence: string[];
  missingInformation: string | null;
};

export type LocalReport = {
  summary: string;
  strengths: string[];
  improvements: string[];
  nextSteps: string[];
  advisoryNotice: string;
  competencies: LocalCompetency[];
  fallback: true;
  answerCount: number;
};

/** A transcript-only report with no automated scores. Used when assessment is unavailable. */
export function localReport(jobTitle: string, transcript: Turn[]): LocalReport {
  const answerCount = transcript.filter((turn) => turn.role === "user").length;
  return {
    summary: `Your interview for ${jobTitle} is complete. Automated assessment was unavailable, so the transcript is provided for review.`,
    strengths: [],
    improvements: [],
    nextSteps: ["Review your answers in the transcript and practise adding specific examples."],
    advisoryNotice: "This is a basic fallback report. No automated scores or hiring recommendations were generated; a human should review the transcript.",
    competencies: [["Technical knowledge", 30], ["Problem-solving", 25], ["Project understanding", 20], ["Answer relevance", 15], ["Role-specific knowledge", 10]].map(([name, maxScore]) => ({
      name: name as string,
      maxScore: maxScore as number,
      score: null,
      explanation: "Not assessed because the assessment service was unavailable.",
      evidence: [],
      missingInformation: "Requires a review of the interview transcript.",
    })),
    fallback: true,
    answerCount,
  };
}
