import { createHmac, timingSafeEqual } from "node:crypto";

const cookieName = "ai_hr_admin";

function secret() { return process.env.AUTH_SECRET || "development-only-change-this-secret"; }
function signature(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }

export function createAdminToken(email: string) {
  const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

export function verifyAdminToken(value?: string) {
  if (!value) return false;
  const [payload, supplied] = value.split(".");
  if (!payload || !supplied) return false;
  const expected = signature(payload);
  if (supplied.length !== expected.length || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) return false;
  try { const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp: number }; return parsed.exp > Date.now(); } catch { return false; }
}

export { cookieName };
