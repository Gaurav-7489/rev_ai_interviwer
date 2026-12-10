"use client";

import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Brand } from "@/components/Brand";

export default function RouteError({ reset }: { reset: () => void }) {
  return <main className="report-page">
    <header className="workspace-top"><Brand /></header>
    <section className="report-empty" aria-labelledby="route-error">
      <p className="eyebrow">Connection interrupted</p>
      <h1 id="route-error">This page couldn’t load.</h1>
      <p>Retry the page, or return to reception to reopen a saved candidate session.</p>
      <div className="report-actions">
        <button className="button button--primary" onClick={reset}><RotateCcw size={16} /> Retry</button>
        <Link className="button button--outline" href="/"><ArrowLeft size={16} /> Reception</Link>
      </div>
    </section>
  </main>;
}
