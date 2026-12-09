"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, RotateCcw, ShieldCheck } from "lucide-react";
import { jsPDF } from "jspdf";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useInterviewStore } from "@/store/interview";

type Report = {
  summary: string; strengths: string[]; improvements: string[]; nextSteps: string[]; advisoryNotice: string;
  competencies: Array<{ name: string; score: number | null; maxScore: number; explanation: string; evidence: string[]; missingInformation: string | null }>;
};

export default function ReportPage() {
  const [report, setReport] = useState<Report | null>(null);
  const transcript = useInterviewStore((s) => s.transcript);
  const reset = useInterviewStore((s) => s.reset);
  useEffect(() => { const frame = requestAnimationFrame(() => { const saved = sessionStorage.getItem("ai-hr-report"); if (saved) setReport(JSON.parse(saved)); }); return () => cancelAnimationFrame(frame); }, []);
  const download = () => {
    if (!report) return;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    let y = 58;
    doc.setFont("helvetica", "bold"); doc.setFontSize(22); doc.text("AI HR — Interview assessment", 48, y); y += 30;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(90); doc.text("Advisory report · human review required", 48, y); y += 28;
    const write = (heading: string, body: string) => { if (y > 720) { doc.addPage(); y = 55; } doc.setTextColor(28); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(heading, 48, y); y += 18; doc.setFont("helvetica", "normal"); doc.setFontSize(10); const lines = doc.splitTextToSize(body, 500); doc.text(lines, 48, y); y += lines.length * 13 + 17; };
    write("Summary", report.summary);
    report.competencies.forEach((c) => write(`${c.name}: ${c.score ?? "Not assessed"}${c.score === null ? "" : `/${c.maxScore}`}`, `${c.explanation}\nEvidence: ${c.evidence.join(" · ") || "None"}${c.missingInformation ? `\nMissing: ${c.missingInformation}` : ""}`));
    write("Strengths", report.strengths.join("\n• ")); write("Areas to improve", report.improvements.join("\n• ")); write("Next steps", report.nextSteps.join("\n• "));
    doc.save("ai-hr-interview-report.pdf");
  };
  if (!report) return <main className="report-empty"><ShieldCheck size={30} /><h1>No generated report in this browser</h1><p>Complete an interview first. AI HR does not invent a report when provider-backed assessment is unavailable.</p><Link href="/">Return to interview room</Link></main>;
  const chart = report.competencies.map((c) => ({ name: c.name, score: c.score, max: c.maxScore }));
  return <main className="report-page"><header className="report-head"><div><div className="brand">AI <span>HR.</span></div><h1>Interview assessment</h1><p>Evidence-led review for Junior Software Developer</p></div><div className="report-actions"><button onClick={download}><Download size={16} /> Download PDF</button><Link href="/" onClick={() => reset()}><RotateCcw size={16} /> New interview</Link></div></header><section className="advisory"><ShieldCheck size={20} /><span>{report.advisoryNotice}</span></section><section className="report-grid"><article className="report-summary"><h2>Summary</h2><p>{report.summary}</p><div className="chart" aria-label="Competency score chart"><ResponsiveContainer width="100%" height={280}><BarChart data={chart} layout="vertical" margin={{ left: 18, right: 18 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" domain={[0, 30]} hide /><YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="score" fill="#376d57" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div></article><div className="report-lists"><article><h2>Strengths</h2><ul>{report.strengths.map((item) => <li key={item}>{item}</li>)}</ul></article><article><h2>Areas to improve</h2><ul>{report.improvements.map((item) => <li key={item}>{item}</li>)}</ul></article><article><h2>Suggested next steps</h2><ul>{report.nextSteps.map((item) => <li key={item}>{item}</li>)}</ul></article></div></section><section className="competency-list"><h2>Competency evidence</h2>{report.competencies.map((c) => <article key={c.name}><div className="score"><strong>{c.score ?? "—"}</strong><span>{c.score === null ? "Not assessed" : `of ${c.maxScore}`}</span></div><div><h3>{c.name}</h3><p>{c.explanation}</p>{c.evidence.length > 0 && <blockquote>“{c.evidence.join("” · “")}”</blockquote>}{c.missingInformation && <small>Missing information: {c.missingInformation}</small>}</div></article>)}</section><section className="transcript-report"><h2>Interview transcript</h2>{transcript.map((turn, i) => <p key={i}><strong>{turn.role === "assistant" ? "AI HR" : "Candidate"}</strong>{turn.content}</p>)}</section></main>;
}
