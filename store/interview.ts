"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { canTransition, type InterviewState } from "@/lib/interview-machine";
import type { GroqRateLimit } from "@/lib/groq-rate-limit";

export type TranscriptTurn = { role: "assistant" | "user"; content: string };

type InterviewStore = {
  state: InterviewState;
  resumeText: string;
  resumeName: string;
  transcript: TranscriptTurn[];
  startedAt: number | null;
  interestLevel: number;
  rateLimit: GroqRateLimit | null;
  error: string | null;
  setState: (next: InterviewState, force?: boolean) => void;
  setResume: (name: string, text: string) => void;
  addTurn: (turn: TranscriptTurn) => void;
  beginSession: () => void;
  setInterestLevel: (value: number) => void;
  setRateLimit: (value: GroqRateLimit | null) => void;
  setError: (error: string | null) => void;
  reset: () => void;
};

export const useInterviewStore = create<InterviewStore>()(persist((set, get) => ({
  state: "IDLE",
  resumeText: "",
  resumeName: "",
  transcript: [],
  startedAt: null,
  interestLevel: 100,
  rateLimit: null,
  error: null,
  setState: (next, force = false) => {
    const current = get().state;
    if (!force && !canTransition(current, next)) throw new Error(`Invalid interview transition: ${current} → ${next}`);
    set({ state: next, error: null });
  },
  setResume: (resumeName, resumeText) => set({ resumeName, resumeText }),
  addTurn: (turn) => set((value) => ({ transcript: [...value.transcript, turn].slice(-50) })),
  beginSession: () => set({ state: "GREETING", startedAt: Date.now(), interestLevel: 100, transcript: [], error: null }),
  setInterestLevel: (value) => set({ interestLevel: Math.max(0, Math.min(100, Math.round(value))) }),
  setRateLimit: (rateLimit) => set({ rateLimit }),
  setError: (error) => set({ error, state: error ? "ERROR" : get().state }),
  reset: () => set({ state: "IDLE", resumeText: "", resumeName: "", transcript: [], startedAt: null, interestLevel: 100, error: null }),
}), {
  name: "ai-hr-interview",
  partialize: ({ state, resumeText, resumeName, transcript, startedAt, interestLevel, rateLimit }) => ({
    state: state === "SPEAKING" ? "READY" : state, resumeText, resumeName, transcript, startedAt, interestLevel, rateLimit,
  }),
  merge: (record, current) => {
    const restored = { ...current, ...(record as Partial<InterviewStore> | undefined) };
    if (["RESUME_UPLOADING", "RESUME_PROCESSING", "ERROR"].includes(restored.state)) {
      restored.state = restored.resumeText ? "READY" : "IDLE";
    }
    return restored;
  },
}));
