export type Turn = { role: "assistant" | "user"; content: string };

const STOP = new Set(("the a an and or but to of in on for with about at by from is are was were be been it its this that these those you your " +
  "me my i we our can could would will just so do did does have has had what how why when which who tell more there their them " +
  "they one any some also into than then very really okay ok sure").split(" "));

function words(text: string) {
  return new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((word) => word.length > 2 && !STOP.has(word)));
}

/** The part of a reply that is the actual question. */
export function questionOf(text: string) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  return sentences.filter((sentence) => sentence.trim().endsWith("?")).join(" ") || sentences.at(-1) || text;
}

export function similarity(a: string, b: string) {
  const left = words(a);
  const right = words(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

/** True when the reply asks something the interviewer has already asked. */
export function repeatsEarlierQuestion(reply: string, history: Turn[]) {
  const asked = questionOf(reply);
  if (!asked.includes("?")) return false;
  return history.some((turn) => turn.role === "assistant" && similarity(asked, questionOf(turn.content)) >= 0.7);
}

export function wantsRepeat(answer: string | undefined) {
  if (!answer) return false;
  return /\b(repeat|say (that|it) again|again\?|didn'?t (catch|hear|get)|pardon|come again|what was the question|rephrase|clarify|not sure what you mean)\b/i
    .test(answer) && answer.split(/\s+/).length < 25;
}

const SLOP = [
  /^(great|good|excellent|fantastic|awesome|wonderful|amazing|perfect|nice|interesting|absolutely|certainly|of course|got it|i see)\b[^.!?]*[.!?]\s*/i,
  /^(that'?s|that is|what) (a )?(great|good|excellent|fantastic|wonderful|interesting|really|very|solid|impressive)[^.!?]*[.!?]\s*/i,
  /^thanks?( you)?( so much)? for (sharing|that|explaining|walking)[^.!?]*[.!?]\s*/i,
  /^i (really )?appreciate[^.!?]*[.!?]\s*/i,
  /^it sounds like[^.!?]*[.!?]\s*/i,
];

/** Strips stock praise openers and text formatting the voice would read aloud. */
export function unslop(text: string) {
  let out = text
    .replace(/[*_#`>]/g, "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\bcan you walk me through\b/gi, "can you explain")
    .replace(/\bI'?d love to hear (about )?/gi, "tell me about ")
    .replace(/\bdelve into\b/gi, "get into")
    .replace(/\bleverag(e|ed|es|ing)\b/gi, (_, end: string) => `us${end}`)
    .replace(/\s+/g, " ")
    .trim();
  for (let pass = 0; pass < 2; pass += 1) {
    for (const pattern of SLOP) {
      const next = out.replace(pattern, "");
      if (next.trim().length >= 12 && next !== out) out = next.charAt(0).toUpperCase() + next.slice(1);
    }
  }
  return out.trim();
}

const PLAN = [
  { stage: "RESUME", note: "Opening. Greet them, introduce yourself as Maya, mention one specific resume item, and ask about it." },
  { stage: "RESUME", note: "You may ask one specific follow-up on what they just said, or move to their projects." },
  { stage: "PROJECTS", note: "Ask about a different project or experience from the resume: what they built and what their part was." },
  { stage: "PROJECTS", note: "One follow-up on that project: a decision they made, a problem they hit, or what they'd change." },
  { stage: "TECHNICAL", note: "Ask a practical technical question related to a skill on their resume or the role." },
  { stage: "TECHNICAL", note: "Ask a different technical question on a new concept. Don't continue the previous one." },
  { stage: "PROBLEM_SOLVING", note: "Give a short realistic scenario (a bug, a slow page, a failing deploy) and ask how they'd approach it." },
  { stage: "BEHAVIORAL", note: "Ask about a real situation: working with others, a deadline, a mistake, or feedback they got." },
  { stage: "CANDIDATE_QUESTIONS", note: "Ask if they have any questions for you about the role or team." },
  { stage: "CONCLUSION", note: "Wrap up now. Answer their question briefly if they asked one, thank them once, say the team will review the conversation. shouldEnd must be true." },
] as const;

export function turnPlan(history: Turn[], elapsedSeconds: number) {
  const answers = history.filter((turn) => turn.role === "user").length;
  let step = Math.min(answers, PLAN.length - 1);
  if (elapsedSeconds >= 540) step = PLAN.length - 1;
  else if (elapsedSeconds >= 470 && step < PLAN.length - 2) step = PLAN.length - 2;
  return { ...PLAN[step], answers, final: step === PLAN.length - 1 };
}

export function turnNotes(history: Turn[], elapsedSeconds: number) {
  const plan = turnPlan(history, elapsedSeconds);
  const asked = history.filter((turn) => turn.role === "assistant").map((turn) => `- ${questionOf(turn.content)}`);
  const last = [...history].reverse().find((turn) => turn.role === "user")?.content;
  const lines = [
    `Turn notes (private):`,
    `Minutes elapsed: ${Math.floor(elapsedSeconds / 60)} of 10. Answers so far: ${plan.answers}.`,
    `This turn: ${plan.stage}. ${plan.note}`,
    asked.length ? `Questions you already asked (never ask these again, even reworded):\n${asked.join("\n")}` : "",
    wantsRepeat(last) ? "The candidate asked you to repeat or clarify. Rephrase your last question in simpler words instead of following the plan." : "",
  ];
  return { plan, text: lines.filter(Boolean).join("\n") };
}
