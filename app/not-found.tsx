import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/Brand";

export default function NotFound() {
  return <main className="report-page">
    <header className="workspace-top"><Brand /></header>
    <section className="report-empty">
      <p className="eyebrow">Page unavailable</p>
      <h1>This room couldn’t be found.</h1>
      <p>Check the address or return to candidate reception.</p>
      <Link className="button button--primary" href="/"><ArrowLeft size={16} /> Return to reception</Link>
    </section>
  </main>;
}
