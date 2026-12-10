import { LoaderCircle } from "lucide-react";
import { Brand } from "@/components/Brand";

export default function AdminLoading() {
  return <main className="report-page">
    <header className="workspace-top"><Brand /></header>
    <section className="report-empty" role="status">
      <LoaderCircle className="spinner" aria-hidden="true" />
      <h1>Opening the workspace…</h1>
    </section>
  </main>;
}
