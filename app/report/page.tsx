"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Download, RotateCcw, ShieldCheck } from "lucide-react";
import { ListenButton } from "@/components/ListenButton";
import { Brand } from "@/components/Brand";
import { assessmentSchema } from "@/lib/schemas";
import { useInterviewStore } from "@/store/interview";

const subscribe = () => () => {};
function readReport() {
  try { return sessionStorage.getItem("ai-hr-report"); }
  catch { return null; }
}

export default function ReportPage() {
  const source = useSyncExternalStore(subscribe, readReport, () => undefined);
  const transcript = useInterviewStore((state) => state.transcript);
  const reset = useInterviewStore((state) => state.reset);
  const parsed = (() => {
    try { return source ? assessmentSchema.safeParse(JSON.parse(source)) : null; }
    catch { return null; }
  })();
  const report = parsed?.success ? parsed.data : null;

  async function download() {
    if (!report) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const left = 48;
    const bottom = 770;
    let y = 58;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("AI HR — Interview assessment", left, y);
    y += 26;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const write = (heading: string, body: string) => {
      if (y > bottom - 40) { doc.addPage(); y = 55; }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.text(heading, left, y);
      y += 18;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const lines: string[] = doc.splitTextToSize(body, 495);
      for (const line of lines) {
        if (y > bottom) { doc.addPage(); y = 55; }
        doc.text(line, left, y);
        y += 13;
      }
      y += 16;
    };
    write("Advisory notice", report.advisoryNotice);
    write("Summary", report.summary);
    for (const item of report.competencies) {
      const score = item.score === null ? "Not assessed" : `${item.score}/${item.maxScore}`;
      const evidence = item.evidence.length ? item.evidence.join("\n") : "No transcript evidence listed.";
      write(`${item.name} — ${score}`, `${item.explanation}\nEvidence: ${evidence}${item.missingInformation ? `\nMissing information: ${item.missingInformation}` : ""}`);
    }
    write("Strengths", report.strengths.join("\n"));
    write("Areas to improve", report.improvements.join("\n"));
    write("Suggested next steps", report.nextSteps.join("\n"));
    doc.save("ai-hr-interview-report.pdf");
  }

  const nextInterview = () => {
    reset();
    sessionStorage.removeItem("ai-hr-report");
  };

  return <main className="report-page">
    <header className="workspace-top"><Brand /><Link className="header-link" href="/"><ArrowLeft size={14} /> Candidate reception</Link></header>
    {report ? <div className="report-content">
      <header className="page-heading report-heading">
        <div><p className="eyebrow"><span /> Advisory assessment</p><h1>Interview assessment.</h1><p>Junior Software Developer</p></div>
        <div className="report-actions"><button className="button button--primary" onClick={() => void download()}><Download size={16} /> Download PDF</button>
          <ListenButton label="Listen to summary" text={report.summary} />
          <Link className="button button--outline" href="/" onClick={nextInterview}><RotateCcw size={15} /> New interview</Link></div>
      </header>
      <div className="report-advisory"><ShieldCheck size={20} /><p>{report.advisoryNotice}</p></div>
      <section className="report-overview">
        <div><h2>Summary</h2><p>{report.summary}</p></div>
        <div><h2>Competency scores</h2><ul className="score-bars">
          {report.competencies.map((item) => <li key={item.name}>
            <div><span>{item.name}</span><strong>{item.score === null ? "Not assessed" : `${item.score} / ${item.maxScore}`}</strong></div>
            {item.score !== null && <meter min={0} max={item.maxScore} value={Math.min(item.score, item.maxScore)} aria-label={item.name} />}
          </li>)}
        </ul></div>
      </section>
      <div className="report-review">
        {([["Strengths", report.strengths], ["Areas to improve", report.improvements], ["Suggested next steps", report.nextSteps]] as const).map(([label, items]) =>
          <section key={label}><h2>{label}</h2>{items.length ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : <p>No findings recorded.</p>}</section>)}
      </div>
      <section className="report-evidence">
        <h2>Competency evidence</h2>
        {report.competencies.map((item) => <article key={item.name}>
          <div><h3>{item.name}</h3><span>{item.score === null ? "Not assessed" : `${item.score} / ${item.maxScore}`}</span></div>
          <div><p>{item.explanation}</p>{item.evidence.map((quote, index) => <blockquote key={index}>“{quote}”</blockquote>)}
            {item.missingInformation && <small>Missing information: {item.missingInformation}</small>}</div>
        </article>)}
      </section>
      <section className="report-transcript"><h2>Interview transcript</h2>
        {transcript.map((turn, index) => <div key={index}><strong>{turn.role === "assistant" ? "AI interviewer" : "Candidate"}</strong><p>{turn.content}</p></div>)}
      </section>
    </div> : <section className="report-empty">
      <ShieldCheck size={25} />
      <h1>{source === undefined ? "Opening assessment…" : "No assessment available."}</h1>
      <p>Complete an interview to see its advisory assessment in this browser.</p>
      <Link className="button button--primary" href="/"><ArrowLeft size={16} /> Return to reception</Link>
    </section>}
  </main>;
}
