import { NextResponse } from "next/server";
import { getGroq } from "@/lib/groq";
import { readGroqRateLimit } from "@/lib/groq-rate-limit";

export const runtime = "nodejs";
const MAX_AUDIO = 12 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File)) return NextResponse.json({ error: "No audio answer was received." }, { status: 400 });
    if (!audio.size || audio.size > MAX_AUDIO) return NextResponse.json({ error: "Audio must be smaller than 12 MB." }, { status: 413 });
    const groq = getGroq();
    const { data: transcription, response: groqResponse } = await groq.audio.transcriptions.create({
      file: audio,
      model: process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo",
      language: "en",
      response_format: "json",
      temperature: 0,
      prompt: "Professional job interview. Preserve technical terms and product names.",
    }).withResponse();
    const text = transcription.text?.trim();
    if (!text) return NextResponse.json({ error: "No intelligible speech was detected. Try again or type your answer." }, { status: 422 });
    return NextResponse.json({ text, rateLimit: readGroqRateLimit(groqResponse.headers) });
  } catch (error) {
    console.error("Transcription error", error);
    const message = error instanceof Error ? error.message : "Transcription failed.";
    if (/GROQ_API_KEY/.test(message)) return NextResponse.json({ error: message }, { status: 503 });
    if (/rate|429/i.test(message)) return NextResponse.json({ error: "Transcription is temporarily rate-limited. Please wait and retry." }, { status: 429 });
    return NextResponse.json({ error: "The audio could not be transcribed. Check your connection and retry." }, { status: 502 });
  }
}
