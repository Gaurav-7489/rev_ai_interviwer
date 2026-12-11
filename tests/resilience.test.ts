import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as interview } from "../app/api/interview/route";
import { POST as report } from "../app/api/report/route";
import { POST as transcribe } from "../app/api/transcribe/route";
import { POST as speech } from "../app/api/speech/route";
import { localInterviewReply, localReport } from "@/lib/interview-fallback";

const groq = vi.hoisted(() => ({ chat: vi.fn(), transcriptions: vi.fn(), speech: vi.fn() }));

vi.mock("@/lib/groq", () => ({
  getGroq: () => ({
    chat: { completions: { create: groq.chat } },
    audio: { transcriptions: { create: groq.transcriptions }, speech: { create: groq.speech } },
  }),
  parseJsonObject: (text: string) => JSON.parse(text),
}));

const reply = { spokenResponse: "What did you build in that project yourself?", stage: "PROJECTS", shouldEnd: false, interestLevel: 80 };
const ok = (content: unknown, headers = new Headers()) => ({
  withResponse: async () => ({ data: { choices: [{ message: { content: JSON.stringify(content) } }] }, response: { headers } }),
});
const fail = (status: number, message: string) => ({
  withResponse: async () => { throw Object.assign(new Error(message), { status }); },
});
const json = (body: unknown) => new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const base = { resume: "Built a React dashboard.", jobTitle: "Junior Software Developer", currentInterest: 100 };

beforeEach(() => {
  process.env.GROQ_API_KEY = "test-key";
  delete process.env.BACKUP_AI_BASE_URL;
  delete process.env.BACKUP_AI_API_KEY;
  delete process.env.BACKUP_AI_CHAT_MODEL;
  groq.chat.mockReset();
  groq.transcriptions.mockReset();
  groq.speech.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GROQ_API_KEY;
});

describe("interview turns never fail", () => {
  it("moves to a backup Groq model when the primary is rate-limited", async () => {
    groq.chat
      .mockImplementationOnce(() => fail(429, "Rate limit reached for model openai/gpt-oss-20b"))
      .mockImplementationOnce(() => ok(reply, new Headers({ "x-ratelimit-remaining-tokens": "4000" })));
    const response = await interview(json({ ...base, messages: [] }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.fallback).toBe(false);
    expect(body.provider).toBe("groq:llama-3.3-70b-versatile");
    expect(body.rateLimit.remainingTokens).toBe(4000);
    expect(groq.chat.mock.calls[1][0].model).toBe("llama-3.3-70b-versatile");
  });

  it("uses the OpenAI-compatible backup when every Groq model is out of tokens", async () => {
    process.env.BACKUP_AI_BASE_URL = "https://backup.example/v1";
    process.env.BACKUP_AI_API_KEY = "backup-key";
    process.env.BACKUP_AI_CHAT_MODEL = "backup-model";
    groq.chat.mockImplementation(() => fail(429, "Rate limit reached"));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }), {
      status: 200, headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const body = await (await interview(json({ ...base, messages: [{ role: "assistant", content: "What is your favourite programming language?" }, { role: "user", content: "I build web apps." }] }))).json();
    expect(body.provider).toBe("backup:chat");
    expect(body.spokenResponse).toBe(reply.spokenResponse);
    expect(fetchMock).toHaveBeenCalledWith("https://backup.example/v1/chat/completions", expect.anything());
  });

  it("continues with a scripted question when no provider can answer", async () => {
    groq.chat.mockImplementation(() => fail(500, "Upstream error"));
    const response = await interview(json({ ...base, messages: [] }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.fallback).toBe(true);
    expect(body.provider).toBe("local");
    expect(body.spokenResponse).toContain("?");
    expect(body.shouldEnd).toBe(false);
  });

  it("still answers when the request body is malformed", async () => {
    groq.chat.mockImplementation(() => fail(429, "Rate limit reached"));
    const response = await interview(new Request("http://localhost", { method: "POST", body: "not json" }));
    expect(response.status).toBe(200);
    expect((await response.json()).spokenResponse).toBeTruthy();
  });

  it("still answers when no AI key is configured", async () => {
    delete process.env.GROQ_API_KEY;
    const body = await (await interview(json({ ...base, messages: [] }))).json();
    expect(body.fallback).toBe(true);
  });
});

describe("reports never fail", () => {
  it("returns a transcript-only report when assessment is unavailable", async () => {
    groq.chat.mockImplementation(() => fail(429, "Rate limit reached"));
    const response = await report(json({ jobTitle: "Developer", resume: "", transcript: [{ role: "assistant", content: "Tell me more?" }, { role: "user", content: "I built a website." }] }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.fallback).toBe(true);
    expect(body.advisoryNotice).toContain("fallback");
    expect(body.competencies.every((item: { score: number | null }) => item.score === null)).toBe(true);
  });

  it("does not reject an incomplete transcript", async () => {
    const response = await report(json({ transcript: "nonsense" }));
    expect(response.status).toBe(200);
    expect((await response.json()).fallback).toBe(true);
  });
});

describe("voice never fails", () => {
  const audioFile = () => new File([new Uint8Array(4000)], "answer.webm", { type: "audio/webm" });
  const formRequest = (file: File | null) => ({
    formData: async () => ({ get: () => file }),
  }) as unknown as Request;

  it("reports transcription as unavailable so the candidate can type", async () => {
    groq.transcriptions.mockImplementation(() => fail(429, "Rate limit reached"));
    const response = await transcribe(formRequest(audioFile()));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.unavailable).toBe(true);
    expect(body.text).toBe("");
  });

  it("transcribes with the backup Groq model after the primary fails", async () => {
    groq.transcriptions
      .mockImplementationOnce(() => fail(429, "Rate limit reached"))
      .mockImplementationOnce(() => ({ withResponse: async () => ({ data: { text: "I built a dashboard." }, response: { headers: new Headers() } }) }));
    const body = await (await transcribe(formRequest(audioFile()))).json();
    expect(body.text).toBe("I built a dashboard.");
    expect(body.provider).toBe("groq:whisper-large-v3");
  });

  it("rejects a request with no audio with a clear message", async () => {
    const response = await transcribe(formRequest(null));
    expect(response.status).toBe(400);
  });

  it("tells the browser voice to take over when speech fails", async () => {
    groq.speech.mockImplementation(() => fail(400, "model_terms_required: accept the terms"));
    const response = await speech(json({ text: "Hello there." }));
    expect(response.status).toBe(428);
  });

  it("tells the client to use browser voice for the session when no AI voice is configured", async () => {
    delete process.env.GROQ_API_KEY;
    const response = await speech(json({ text: "Hello there." }));
    expect(response.status).toBe(204);
    expect(response.headers.get("x-voice-block")).toBe("session");
  });

  it("uses browser voice for one question when the AI voice fails temporarily", async () => {
    groq.speech.mockImplementation(() => fail(500, "Upstream error"));
    const response = await speech(json({ text: "Hello there." }));
    expect(response.status).toBe(204);
    expect(response.headers.get("x-voice-block")).toBeNull();
  });
});

describe("local interviewer", () => {
  it("repeats the previous question when the candidate asks for it", () => {
    const history = [{ role: "assistant" as const, content: "What was your role on the project?" }, { role: "user" as const, content: "Sorry, can you repeat that?" }];
    expect(localInterviewReply(history, 60, 90).spokenResponse).toBe("What was your role on the project?");
  });

  it("ends the interview at the planned time limit", () => {
    const history = [{ role: "assistant" as const, content: "Hi?" }, { role: "user" as const, content: "Hello." }];
    expect(localInterviewReply(history, 550, 90).shouldEnd).toBe(true);
  });

  it("builds a transcript-only report with no scores", () => {
    const result = localReport("Developer", [{ role: "user", content: "Answer" }]);
    expect(result.answerCount).toBe(1);
    expect(result.competencies.every((item) => item.score === null)).toBe(true);
  });
});
