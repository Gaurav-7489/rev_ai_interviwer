"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useAudioMeter() {
  const [level, setLevel] = useState(0);
  const stopRef = useRef<(() => void) | null>(null);
  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setLevel(0);
  }, []);
  const start = useCallback((source: MediaStream | HTMLAudioElement) => {
    stop();
    if (!window.AudioContext) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    const input = source instanceof MediaStream ? context.createMediaStreamSource(source) : context.createMediaElementSource(source);
    input.connect(analyser);
    if (source instanceof HTMLAudioElement) analyser.connect(context.destination);
    const samples = new Uint8Array(analyser.fftSize);
    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let energy = 0;
      for (const value of samples) energy += ((value - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(energy / samples.length) * 4));
    }, 65);
    void context.resume().catch(() => {});
    stopRef.current = () => {
      window.clearInterval(timer);
      input.disconnect();
      analyser.disconnect();
      void context.close().catch(() => {});
    };
  }, [stop]);
  useEffect(() => () => stopRef.current?.(), []);
  return { level, start, stop };
}
