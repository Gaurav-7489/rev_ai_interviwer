"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { ListenButton } from "@/components/ListenButton";
import { Brand } from "@/components/Brand";

export default function AdminLogin() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), password: data.get("password") }),
      });
      const body = await response.json();
      if (!response.ok) { setError(body.error); return; }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Sign-in could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="admin-login">
    <header className="workspace-top"><Brand /><Link className="header-link" href="/"><ArrowLeft size={14} /> Candidate reception</Link></header>
    <section className="login-layout">
      <div className="login-image" aria-hidden="true" />
      <form className="login-form" onSubmit={submit}>
        <p className="eyebrow"><LockKeyhole size={14} /> Staff access</p>
        <h1>HR workspace.</h1>
        <p>Sign in to manage roles, invitations, and candidate review.</p>
        <ListenButton text="Sign in with your administrator email and password to open the recruitment workspace." />
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button--primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <ArrowRight size={16} /></button>
      </form>
    </section>
  </main>;
}
