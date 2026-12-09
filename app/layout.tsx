import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI HR — Virtual Interviewer",
  description: "A voice-led, evidence-based virtual interview experience.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
