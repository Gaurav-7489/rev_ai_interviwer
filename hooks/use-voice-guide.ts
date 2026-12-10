"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createDeviceUtterance } from "@/lib/device-speech";

export function useVoiceGuide() {
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const [reading, setReading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const stop = useCallback(() => {
    if (!active.current) return;
    active.current.onend = null;
    active.current.onerror = null;
    active.current = null;
    window.speechSynthesis.cancel();
    setReading(false);
  }, []);

  useEffect(() => stop, [stop]);

  const say = useCallback((text: string) => {
    stop();
    const utterance = createDeviceUtterance(text);
    if (!utterance) { setUnavailable(true); return; }
    const finish = (failed: boolean) => {
      if (active.current !== utterance) return;
      active.current = null;
      setReading(false);
      if (failed) setUnavailable(true);
    };
    active.current = utterance;
    utterance.onend = () => finish(false);
    utterance.onerror = (event) => finish(!["canceled", "interrupted"].includes(event.error));
    setUnavailable(false);
    setReading(true);
    window.speechSynthesis.speak(utterance);
  }, [stop]);

  return { say, stop, reading, unavailable };
}
