"use client";

import { Volume2 } from "lucide-react";
import { useVoiceGuide } from "@/hooks/use-voice-guide";

export function ListenButton({ text, label = "Hear instructions" }: { text: string; label?: string }) {
  const { say, stop, reading, unavailable } = useVoiceGuide();
  return <>
    <button className="button button--outline" type="button" onClick={() => reading ? stop() : say(text)}>
      <Volume2 size={16} /> {reading ? "Stop reading" : label}
    </button>
    {unavailable && <small className="voice-guide-note" role="status">Device voice unavailable</small>}
  </>;
}
