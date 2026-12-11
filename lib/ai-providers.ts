import { getGroq, parseJsonObject } from "@/lib/groq";

// Server-only. Every AI call goes through one of these functions so that a provider that is
// rate-limited, out of credit, misconfigured or slow is skipped automatically. Callers receive
// either a result or an AiUnavailableError, and then fall back to local behaviour.
//
// Order of attempts:
//   1. Groq chat / speech-to-text / text-to-speech with the primary model
//   2. Groq backup models (separate quotas per model), chat and speech-to-text only
//   3. Optional OpenAI-compatible backup endpoint (BACKUP_AI_*), if configured

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ProviderResult<T> = { value: T; provider: string; headers: Headers | null };

export class AiUnavailableError extends Error {
  readonly attempts: string[];
  constructor(attempts: string[]) {
    super(`No AI provider could complete the request. ${attempts.join("; ") || "No provider is configured."}`);
    this.name = "AiUnavailableError";
    this.attempts = attempts;
  }
}

const DEFAULT_CHAT_BACKUPS = "llama-3.3-70b-versatile,llama-3.1-8b-instant";
const DEFAULT_STT_BACKUPS = "whisper-large-v3";
const ATTEMPT_TIMEOUT_MS = 10_000;
const MIN_ATTEMPT_MS = 1_000;

const list = (value: string | undefined, fallback: string) =>
  (value?.trim() ? value : fallback).split(",").map((item) => item.trim()).filter(Boolean);
const unique = (items: string[]) => [...new Set(items)];

function groqConfigured() {
  return Boolean(process.env.GROQ_API_KEY);
}

function backup() {
  const baseUrl = process.env.BACKUP_AI_BASE_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.BACKUP_AI_API_KEY?.trim();
  if (!baseUrl || !apiKey) return null;
  return {
    baseUrl,
    apiKey,
    chatModel: process.env.BACKUP_AI_CHAT_MODEL?.trim() || "",
    sttModel: process.env.BACKUP_AI_STT_MODEL?.trim() || "",
    ttsModel: process.env.BACKUP_AI_TTS_MODEL?.trim() || "",
    ttsVoice: process.env.BACKUP_AI_TTS_VOICE?.trim() || "alloy",
  };
}

/** True when at least one provider could be tried. */
export function anyProviderConfigured() {
  return groqConfigured() || Boolean(backup());
}

function describe(error: unknown) {
  if (error instanceof Error) {
    const status = (error as { status?: number }).status;
    return `${status ? `${status} ` : ""}${error.message.slice(0, 400)}`;
  }
  return String(error).slice(0, 400);
}

function timeoutFor(deadline: number) {
  return Math.min(ATTEMPT_TIMEOUT_MS, Math.max(MIN_ATTEMPT_MS, deadline - Date.now()));
}

function outOfTime(deadline: number) {
  return deadline - Date.now() < MIN_ATTEMPT_MS;
}

export function chatModels() {
  return unique([process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b", ...list(process.env.GROQ_CHAT_FALLBACK_MODELS, DEFAULT_CHAT_BACKUPS)]);
}

/**
 * Runs a chat completion that must return a JSON object, and validates it with `parse`.
 * A model that returns invalid JSON or a reply that fails validation counts as a failure
 * and the next provider is tried.
 */
export async function completeJson<T>(messages: ChatMessage[], options: {
  temperature: number;
  deadline: number;
  parse: (raw: unknown) => T;
}): Promise<ProviderResult<T>> {
  const attempts: string[] = [];

  if (groqConfigured()) {
    for (const model of chatModels()) {
      if (outOfTime(options.deadline)) { attempts.push("out of time"); break; }
      try {
        const groq = getGroq();
        const { data, response } = await groq.chat.completions.create({
          model,
          temperature: options.temperature,
          ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" as const } : {}),
          response_format: { type: "json_object" },
          messages,
        }, { timeout: timeoutFor(options.deadline), maxRetries: 0 }).withResponse();
        const value = options.parse(parseJsonObject(data.choices[0]?.message?.content || ""));
        return { value, provider: `groq:${model}`, headers: response.headers };
      } catch (error) {
        attempts.push(`groq:${model} ${describe(error)}`);
      }
    }
  }

  const alternate = backup();
  if (alternate?.chatModel && !outOfTime(options.deadline)) {
    try {
      const response = await fetch(`${alternate.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${alternate.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model: alternate.chatModel, temperature: options.temperature, response_format: { type: "json_object" }, messages }),
        signal: AbortSignal.timeout(timeoutFor(options.deadline)),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const json = await response.json() as { choices?: { message?: { content?: string } }[] };
      const value = options.parse(parseJsonObject(json.choices?.[0]?.message?.content || ""));
      return { value, provider: "backup:chat", headers: null };
    } catch (error) {
      attempts.push(`backup:chat ${describe(error)}`);
    }
  }

  throw new AiUnavailableError(attempts);
}

/** Speech-to-text. Tries Groq models in order, then the backup endpoint. */
export async function transcribeAudio(file: File): Promise<ProviderResult<string>> {
  const attempts: string[] = [];
  const deadline = Date.now() + 25_000;

  if (groqConfigured()) {
    const models = unique([process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo", ...list(process.env.GROQ_STT_FALLBACK_MODELS, DEFAULT_STT_BACKUPS)]);
    for (const model of models) {
      if (outOfTime(deadline)) break;
      try {
        const groq = getGroq();
        const { data, response } = await groq.audio.transcriptions.create({
          file,
          model,
          language: "en",
          response_format: "json",
          temperature: 0,
          prompt: "Professional job interview. Preserve technical terms and product names.",
        }, { timeout: timeoutFor(deadline), maxRetries: 0 }).withResponse();
        return { value: data.text ?? "", provider: `groq:${model}`, headers: response.headers };
      } catch (error) {
        attempts.push(`groq:${model} ${describe(error)}`);
      }
    }
  }

  const alternate = backup();
  if (alternate?.sttModel && !outOfTime(deadline)) {
    try {
      const form = new FormData();
      form.append("file", file, file.name || "answer.webm");
      form.append("model", alternate.sttModel);
      form.append("language", "en");
      const response = await fetch(`${alternate.baseUrl}/audio/transcriptions`, {
        method: "POST",
        headers: { authorization: `Bearer ${alternate.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(timeoutFor(deadline)),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const json = await response.json() as { text?: string };
      return { value: json.text ?? "", provider: "backup:stt", headers: null };
    } catch (error) {
      attempts.push(`backup:stt ${describe(error)}`);
    }
  }

  throw new AiUnavailableError(attempts);
}

/** Text-to-speech. Returns audio bytes, or throws so the browser voice can take over. */
export async function synthesizeSpeech(text: string): Promise<ProviderResult<{ audio: ArrayBuffer; contentType: string }>> {
  const attempts: string[] = [];
  const deadline = Date.now() + 15_000;

  if (groqConfigured()) {
    try {
      const groq = getGroq();
      const { data, response } = await groq.audio.speech.create({
        model: process.env.GROQ_TTS_MODEL || "canopylabs/orpheus-v1-english",
        voice: process.env.GROQ_TTS_VOICE || "hannah",
        input: text,
        response_format: "wav",
      }, { timeout: timeoutFor(deadline), maxRetries: 0 }).withResponse();
      return { value: { audio: await data.arrayBuffer(), contentType: "audio/wav" }, provider: "groq:tts", headers: response.headers };
    } catch (error) {
      attempts.push(`groq:tts ${describe(error)}`);
    }
  }

  const alternate = backup();
  if (alternate?.ttsModel && !outOfTime(deadline)) {
    try {
      const response = await fetch(`${alternate.baseUrl}/audio/speech`, {
        method: "POST",
        headers: { authorization: `Bearer ${alternate.apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model: alternate.ttsModel, voice: alternate.ttsVoice, input: text, response_format: "mp3" }),
        signal: AbortSignal.timeout(timeoutFor(deadline)),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return {
        value: { audio: await response.arrayBuffer(), contentType: response.headers.get("content-type") || "audio/mpeg" },
        provider: "backup:tts",
        headers: null,
      };
    } catch (error) {
      attempts.push(`backup:tts ${describe(error)}`);
    }
  }

  throw new AiUnavailableError(attempts);
}
