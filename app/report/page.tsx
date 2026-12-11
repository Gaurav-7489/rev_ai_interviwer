"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Download, RotateCcw, ShieldCheck } from "lucide-react";
import { ListenButton } from "@/components/ListenButton";
import { Brand } from "@/components/Brand";
import { clearReport, readReport, subscribeToReport } from "@/lib/session-report";
import { assessmentSchema } from "@/lib/schemas";
import { useInterviewStore } from "@/store/interview";

function formatScore(score: number | null, maxScore: number) {
  return score === null ? "Not assessed" : `${Math.min(score, maxScore)} / ${maxScore}`;
}

export default function ReportPage() {
  const source = useSyncExternalStore(subscribeToReport, readReport, () => undefined);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const transcript = useInterviewStore((state) => state.transcript);
  const reset = useInterviewStore((state) => state.reset);
  const parsed = (() => {
    try { return source ? assessmentSchema.safeParse(JSON.parse(source)) : null; }
    catch { return null; }
  })();
  const report = parsed?.success ? parsed.data : null;

  const scores = report?.competencies ?? [];
  const totals = scores.reduce((total, item) => item.score === null ? total : {
    earned: total.earned + Math.min(item.score, item.maxScore),
    possible: total.possible + item.maxScore,
    count: total.count + 1,
  }, { earned: 0, possible: 0, count: 0 });
  const percent = totals.possible > 0 ? Math.round(100 * totals.earned / totals.possible) : null;
  const coverage = `${totals.count} of ${scores.length} competencies assessed`;

  async function download() {
    if (!report || downloading) return;
    setDownloadError(false);
    setDownloading(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const left = 48;
      const bottom = 770;
      let y = 58;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("AI HR / Interview assessment", left, y);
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
      write("Overall score", `${percent === null ? "Not assessed" : `${percent}% of assessed points`}\n${coverage}`);
      for (const item of report.competencies) {
        const score = formatScore(item.score, item.maxScore);
        const evidence = item.evidence.length ? item.evidence.join("\n") : "No transcript evidence listed.";
        write(`${item.name} — ${score}`, `${item.explanation}\nEvidence: ${evidence}${item.missingInformation ? `\nMissing information: ${item.missingInformation}` : ""}`);
      }
      write("Strengths", report.strengths.join("\n"));
      write("Areas to improve", report.improvements.join("\n"));
      write("Suggested next steps", report.nextSteps.join("\n"));
      if (transcript.length) {
        write("Transcript", transcript.map((turn) => `${turn.role === "assistant" ? "Maya" : "Candidate"}: ${turn.content}`).join("\n\n"));
      }
      doc.save("ai-hr-interview-report.pdf");
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  const nextInterview = () => {
    reset();
    clearReport();
  };

  return <main className="report-page">
    <header className="workspace-top"><Brand /><Link className="header-link" href="/"><ArrowLeft size={14} /> Candidate reception</Link></header>
    {report ? <div className="report-content">
      <header className="page-heading report-heading">
        <div><h1>Interview assessment</h1><p>Junior Software Developer</p></div>
        <div className="report-actions"><button className="button button--primary" disabled={downloading} onClick={() => void download()}><Download size={16} /> {downloading ? "Preparing PDF…" : "Download report"}</button>
          <ListenButton label="Listen to summary" text={report.summary} />
          <Link className="button button--outline" href="/" onClick={nextInterview}><RotateCcw size={15} /> New interview</Link></div>
      </header>
      {downloadError && <p className="report-download-error" role="alert">The PDF could not be downloaded. Try again.</p>}
      <div className="report-overview">
        <section className="score-overall" aria-labelledby="overall-title">
          <p className="report-kicker">Assessment overview</p><h2 id="overall-title">Overall score</h2>
          <div className="score-donut" role="img" aria-label={percent === null ? "No score available" : `${percent}% of assessed points`}>
            <svg aria-hidden="true" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="50" fill="none" stroke="#e7ede7" strokeWidth="9" />
              {percent !== null && percent > 0 && <circle cx="60" cy="60" r="50" fill="none" stroke="#42805b"
                strokeWidth="9" pathLength="100" strokeDasharray={`${percent} 100`} strokeLinecap="round" transform="rotate(-90 60 60)" />}
            </svg>
            <span>{percent === null ? "—" : `${percent}%`}</span>
          </div>
          <p>{totals.possible > 0 ? `${totals.earned} of ${totals.possible} assessed points` : "No scored competencies"}</p>
          <p>{coverage}</p>
        </section>
        <section aria-labelledby="competency-title">
          <p className="report-kicker">Performance breakdown</p><h2 id="competency-title">Competency scores</h2><p className="score-context">{coverage}</p>
          {scores.length ? <ul className="score-bars">
            {scores.map((item) => <li key={item.name}>
              <div><span>{item.name}</span><strong>{formatScore(item.score, item.maxScore)}</strong></div>
              {item.score !== null && <span className="score-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, 100 * item.score / item.maxScore)}%` }} /></span>}
            </li>)}
          </ul> : <p>No competency scores were recorded.</p>}
        </section>
      </div>
      <section className="report-summary"><h2>Assessment summary</h2><p>{report.summary}</p></section>
      <div className="report-advisory"><ShieldCheck size={17} /><p>{report.advisoryNotice}</p></div>
      <div className="report-review">
        {([["Strengths", report.strengths], ["Areas to improve", report.improvements], ["Suggested next steps", report.nextSteps]] as const).map(([label, items]) =>
          <section key={label}><h2>{label}</h2>{items.length ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : <p>No findings recorded.</p>}</section>)}
      </div>
      <section className="report-evidence">
        <h2>Competency evidence</h2>
        {scores.map((item) => <article key={item.name}>
          <div><h3>{item.name}</h3><span>{formatScore(item.score, item.maxScore)}</span></div>
          <div><p>{item.explanation}</p>{item.evidence.map((quote, index) => <blockquote key={index}>“{quote}”</blockquote>)}
            {item.missingInformation && <small>Missing information: {item.missingInformation}</small>}</div>
        </article>)}
      </section>
      {transcript.length > 0 && <section className="report-transcript"><h2>Interview transcript</h2>
        {transcript.map((turn, index) => <div key={index}><strong>{turn.role === "assistant" ? "AI interviewer" : "Candidate"}</strong><p>{turn.content}</p></div>)}
      </section>}
    </div> : <section className="report-empty">
      <ShieldCheck size={25} />
      <h1>{source === undefined ? "Opening assessment…" : "No assessment available."}</h1>
      <p>Complete an interview to see its advisory assessment in this browser.</p>
      <Link className="button button--primary" href="/"><ArrowLeft size={16} /> Return to reception</Link>
    </section>}
  </main>;
}
