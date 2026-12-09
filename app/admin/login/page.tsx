"use client";

import { FormEvent, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";

export default function AdminLogin() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: data.get("email"), password: data.get("password") }) });
    const body = await response.json(); setBusy(false);
    if (!response.ok) { setError(body.error); return; }
    router.push("/admin"); router.refresh();
  };
  return <main className="admin-login"><form onSubmit={submit}><LockKeyhole size={25} /><div className="brand">AI <span>HR.</span></div><h1>HR administration</h1><p>Sign in to manage jobs, invitations, and human review.</p><label>Email<input name="email" type="email" defaultValue="admin@aihr.local" autoComplete="username" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label>{error && <div className="form-error" role="alert">{error}</div>}<button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button><small>Change the local default credentials in <code>.env.local</code> before sharing this app.</small></form></main>;
}
