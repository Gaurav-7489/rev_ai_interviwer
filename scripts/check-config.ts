const required = ["DATABASE_URL", "AUTH_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"];
const optional = ["GROQ_API_KEY", "GROQ_CHAT_MODEL", "GROQ_STT_MODEL", "GROQ_TTS_MODEL", "GROQ_TTS_VOICE"];
let failed = false;

console.log("AI HR configuration check\n");
for (const key of required) {
  const value = process.env[key];
  const weak = key === "AUTH_SECRET" && (!value || value.length < 32);
  if (!value || weak) { console.error(`✗ ${key}: ${weak ? "must be at least 32 characters" : "missing"}`); failed = true; }
  else console.log(`✓ ${key}`);
}
for (const key of optional) console.log(`${process.env[key] ? "✓" : "○"} ${key}${process.env[key] ? "" : " (live provider feature unavailable)"}`);
if (process.env.ADMIN_PASSWORD === "change-me") { console.error("✗ ADMIN_PASSWORD still uses the local demonstration default"); failed = true; }
if (failed) process.exitCode = 1;
