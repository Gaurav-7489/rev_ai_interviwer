import { NextResponse } from "next/server";
import { z } from "zod";
import { AiUnavailableError, anyProviderConfigured, synthesizeSpeech } from "@/lib/ai-providers";
import { forwardGroqRateHeaders } from "@/lib/groq-rate-limit";

export const runtime = "nodejs";

const speechRequestSchema = z.object({
  text: z.string().trim().min(1).max(1200),
});

export async function POST(request: Request) {
  let text: string;
  try {
    text = speechRequestSchema.parse(await request.json()).text;
  } catch {
    return NextResponse.json({ error: "A question is required." }, { status: 400 });
  }

  try {
    const result = await synthesizeSpeech(text);
    const responseHeaders = result.headers ? forwardGroqRateHeaders(result.headers) : new Headers();
    responseHeaders.set("content-type", result.value.contentType);
    responseHeaders.set("content-length", String(result.value.audio.byteLength));
    responseHeaders.set("cache-control", "no-store");
    responseHeaders.set("x-voice-provider", result.provider);
    return new Response(result.value.audio, { headers: responseHeaders });
  } catch (error) {
    console.warn("Speech providers unavailable; the browser voice will be used.", error instanceof Error ? error.message : error);
    const attempts = error instanceof AiUnavailableError ? error.attempts.join(" ") : "";
    if (/model_terms_required|requires terms acceptance/i.test(attempts)) return NextResponse.json({
      error: "Groq voice is connected, but the Orpheus model terms must be accepted once by your Groq organization administrator.",
      actionUrl: "https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english",
    }, { status: 428 });
    // No AI voice at all: 204 keeps the browser console clean, and the header tells the client to stop asking this session.
    if (!anyProviderConfigured()) return new Response(null, { status: 204, headers: { "x-voice-block": "session" } });
    // A transient failure: 204 with no session block, so the browser voice speaks this question and the next one retries.
    return new Response(null, { status: 204 });
  }
}
