import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    status: "ok",
    aiConfigured: Boolean(process.env.GROQ_API_KEY),
    chatModel: process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b",
    sttModel: process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo",
    ttsProvider: process.env.TTS_PROVIDER || "browser",
    ttsModel: process.env.GROQ_TTS_MODEL || "canopylabs/orpheus-v1-english",
    ttsVoice: process.env.GROQ_TTS_VOICE || "hannah",
  });
}
