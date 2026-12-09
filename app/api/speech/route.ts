import { NextResponse } from "next/server";
import { z } from "zod";
import { getGroq } from "@/lib/groq";
import { forwardGroqRateHeaders } from "@/lib/groq-rate-limit";

export const runtime = "nodejs";

const speechRequestSchema = z.object({
  text: z.string().trim().min(1).max(1200),
});

export async function POST(request: Request) {
  try {
    const { text } = speechRequestSchema.parse(await request.json());
    const groq = getGroq();
    const { data: speech, response: groqResponse } = await groq.audio.speech.create({
      model: process.env.GROQ_TTS_MODEL || "canopylabs/orpheus-v1-english",
      voice: process.env.GROQ_TTS_VOICE || "hannah",
      input: text,
      response_format: "wav",
    }).withResponse();
    const audio = await speech.arrayBuffer();
    const responseHeaders = forwardGroqRateHeaders(groqResponse.headers);
    responseHeaders.set("content-type", "audio/wav");
    responseHeaders.set("content-length", String(audio.byteLength));
    responseHeaders.set("cache-control", "no-store");
    return new Response(audio, { headers: responseHeaders });
  } catch (error) {
    console.error("Speech generation error", error);
    const message = error instanceof Error ? error.message : "Speech generation failed.";
    if (/GROQ_API_KEY/.test(message)) return NextResponse.json({ error: message }, { status: 503 });
    if (/model_terms_required|requires terms acceptance/i.test(message)) return NextResponse.json({
      error: "Groq voice is connected, but the Orpheus model terms must be accepted once by your Groq organization administrator.",
      actionUrl: "https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english",
    }, { status: 428 });
    if (/rate|429/i.test(message)) return NextResponse.json({ error: "Voice generation is temporarily rate-limited." }, { status: 429 });
    return NextResponse.json({ error: "The AI voice could not be generated. Browser voice will be used instead." }, { status: 502 });
  }
}
