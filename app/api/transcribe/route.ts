import { NextResponse } from "next/server";
import { transcribeAudio } from "@/lib/ai-providers";
import { readGroqRateLimit, type GroqRateLimit } from "@/lib/groq-rate-limit";

export const runtime = "nodejs";
const MAX_AUDIO = 12 * 1024 * 1024;

export async function POST(request: Request) {
  let audio: FormDataEntryValue | null = null;
  try {
    const form = await request.formData();
    audio = form.get("audio");
  } catch {
    return NextResponse.json({ error: "No audio answer was received." }, { status: 400 });
  }
  if (!(audio instanceof File) || !audio.size) return NextResponse.json({ error: "No audio answer was received." }, { status: 400 });
  if (audio.size > MAX_AUDIO) return NextResponse.json({ error: "Audio must be smaller than 12 MB." }, { status: 413 });

  try {
    const result = await transcribeAudio(audio);
    const text = result.value.trim();
    if (!text) return NextResponse.json({ error: "No intelligible speech was detected. Try again or type your answer." }, { status: 422 });
    const rateLimit: GroqRateLimit | null = result.headers ? readGroqRateLimit(result.headers) : null;
    return NextResponse.json({ text, rateLimit, provider: result.provider });
  } catch (error) {
    // Every speech-to-text provider failed. The client keeps the mic open for a retry and offers typed answers.
    console.warn("Transcription providers unavailable; the candidate can type the answer.", error instanceof Error ? error.message : error);
    return NextResponse.json({
      text: "",
      unavailable: true,
      error: "Voice transcription is unavailable right now. Type your answer to continue.",
    });
  }
}
