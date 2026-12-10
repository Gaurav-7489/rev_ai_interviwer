"use client";

import { useSyncExternalStore } from "react";
import type { GroqRateLimit } from "@/lib/groq-rate-limit";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function getSnapshot() {
  try { return localStorage.getItem("ai-hr-interview"); }
  catch { return null; }
}

export function ProviderDiagnostics() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => null);
  let quota: GroqRateLimit | undefined;
  try { quota = snapshot ? JSON.parse(snapshot).state?.rateLimit : undefined; }
  catch { /* Local diagnostics may be unavailable. */ }
  return (
    <details className="workspace-disclosure">
      <summary>Provider diagnostics</summary>
      {quota ? <div className="diagnostic-grid">
        <div><span>Daily requests remaining</span><strong>{quota.remainingRequests ?? "—"} / {quota.limitRequests ?? "—"}</strong>{quota.resetRequests && <small>Reset interval at capture {quota.resetRequests}</small>}</div>
        <div><span>Minute tokens remaining</span><strong>{quota.remainingTokens ?? "—"} / {quota.limitTokens ?? "—"}</strong>{quota.resetTokens && <small>Reset interval at capture {quota.resetTokens}</small>}</div>
        <p>Organization-wide Groq response headers last seen by this browser at {new Date(quota.observedAt).toLocaleTimeString()}.</p>
      </div> : <p>No Groq usage headers have been observed in this browser.</p>}
    </details>
  );
}
