import { NextResponse } from "next/server";
import { z } from "zod";
import { cookieName, createAdminToken } from "@/lib/auth";

const credentials = z.object({ email: z.string().email(), password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const input = credentials.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  const email = process.env.ADMIN_EMAIL || "admin@aihr.local";
  const password = process.env.ADMIN_PASSWORD || "change-me";
  if (input.data.email !== email || input.data.password !== password) return NextResponse.json({ error: "Those administrator credentials were not accepted." }, { status: 401 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieName, createAdminToken(email), { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 8 * 60 * 60 });
  return response;
}
