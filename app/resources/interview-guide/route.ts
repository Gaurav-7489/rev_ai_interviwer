import { jsPDF } from "jspdf";

export const dynamic = "force-static";

const sections = [
  {
    title: "Before you start",
    text: "Have your resume ready as a PDF, DOCX, or TXT file under 5 MB. Set aside ten minutes. Use headphones if you plan to speak, and check your microphone on the setup screen. You can type answers and keep your camera off.",
  },
  {
    title: "Prepare two project examples",
    text: "Choose one project you built and one problem you helped solve. For each, explain your role, one decision you made, and the outcome. Mention a concrete result if you have one.",
  },
  {
    title: "Practice these questions",
    text: "1. What did you build, and which part did you own?\n2. How did you diagnose a bug before choosing a fix?\n3. What trade-off did you make, and what would you change now?\n4. How would you check why a page is loading slowly?",
  },
  {
    title: "During the interview",
    text: "Wait for Maya to finish speaking, then answer. In hands-free mode, a pause sends your answer. Use Send now to submit manually, Replay question to hear it again, or Type answer to switch to text.",
  },
  {
    title: "After the interview",
    text: "Open your assessment to review scored competencies, transcript evidence, and suggested next steps. Download the PDF if you want to keep a copy.",
  },
];

export function GET() {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  pdf.setProperties({ title: "Interview preparation guide", author: "AI HR" });
  pdf.setFillColor("#eaece7");
  pdf.rect(0, 0, 595, 159, "F");
  pdf.setTextColor("#263d34");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("AI HR  /  CANDIDATE RESOURCES", 48, 48);
  pdf.setFontSize(30);
  pdf.text("Interview preparation guide", 48, 94);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(12);
  pdf.text("Junior Software Developer", 48, 122);

  let y = 197;
  for (const section of sections) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.setTextColor("#263d34");
    pdf.text(section.title, 48, y);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor("#424b47");
    const lines: string[] = pdf.splitTextToSize(section.text, 488);
    pdf.text(lines, 48, y + 21, { lineHeightFactor: 1.45 });
    y += 45 + lines.length * 16;
  }

  return new Response(pdf.output("arraybuffer"), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'attachment; filename="interview-preparation-guide.pdf"',
    },
  });
}
