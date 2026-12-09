import Groq from "groq-sdk";

export function getGroq() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured. Add it to .env.local and restart the server.");
  return new Groq({ apiKey });
}

export function parseJsonObject(text: string) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI provider returned an invalid structured response.");
  return JSON.parse(text.slice(start, end + 1)) as unknown;
}
