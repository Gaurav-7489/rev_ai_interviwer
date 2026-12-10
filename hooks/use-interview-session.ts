"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createDeviceUtterance } from "@/lib/device-speech";
import { readGroqRateLimit } from "@/lib/groq-rate-limit";
import { type TranscriptTurn, useInterviewStore } from "@/store/interview";
import { useAudioMeter } from "./use-audio-meter";

export const jobTitle = "Junior Software Developer";
const duration = 600;
const formats = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
type Retry = "turn" | "report" | "answer" | "resume";

async function jsonPost(path: string, data: unknown, signal?: AbortSignal) {
  return fetch(path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data), signal,
  });
}

export function useInterviewSession() {
  const store = useInterviewStore();
  const { setState, setResume, addTurn, beginSession, setInterestLevel, setRateLimit, setError } = store;
  const router = useRouter();
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const [micStatus, setMicStatus] = useState<"off" | "ready" | "blocked">("off");
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const [notice, setNotice] = useState("");
  const [recording, setRecording] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(duration);
  const [retry, setRetry] = useState<Retry | null>(null);
  const [endedWithoutReport, setEndedWithoutReport] = useState(false);
  const [seatEntered, setSeatEntered] = useState(false);
  const cameraRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const mediaAllowed = useRef(false);
  const cameraPending = useRef(false);
  const micPending = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const work = useRef<AbortController | null>(null);
  const reportPending = useRef(false);
  const timedOut = useRef(false);
  const [interviewerAudio, setInterviewerAudio] = useState(true);
  const interviewerAudioRef = useRef(true);
  const voice = useRef<AbortController | null>(null);
  const voiceFinish = useRef<(() => void) | null>(null);
  const voiceTimer = useRef(0);
  const audio = useRef<{ node: HTMLAudioElement; url: string } | null>(null);
  const audioMeter = useAudioMeter();
  const { start: startMeter, stop: stopMeter } = audioMeter;

  const stopVoice = useCallback(() => {
    voice.current?.abort();
    voice.current = null;
    voiceFinish.current = null;
    window.clearTimeout(voiceTimer.current);
    window.speechSynthesis?.cancel();
    const playing = audio.current;
    if (playing) {
      playing.node.onended = null;
      playing.node.onerror = null;
      playing.node.pause();
      URL.revokeObjectURL(playing.url);
      audio.current = null;
    }
    stopMeter();
  }, [stopMeter]);

  const stopDevices = useCallback(() => {
    if (recorder.current) {
      recorder.current.onstop = null;
      if (recorder.current.state !== "inactive") recorder.current.stop();
      recorder.current = null;
    }
    cameraRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current?.getTracks().forEach((track) => track.stop());
    cameraRef.current = null;
    micRef.current = null;
    setCamera(null);
    setMicStatus("off");
    setRecording(false);
    stopMeter();
  }, [stopMeter]);

  useEffect(() => () => {
    work.current?.abort();
    stopVoice();
    stopDevices();
  }, [stopDevices, stopVoice]);

  const allowMedia = (allowed: boolean) => {
    mediaAllowed.current = allowed;
    if (!allowed) stopDevices();
  };

  const failure = useCallback((reason: unknown, fallback: string, action: Retry) => {
    setRetry(action);
    setError(reason instanceof Error ? reason.message : fallback);
  }, [setError]);

  const finishInterview = useCallback(async () => {
    if (reportPending.current) return;
    const { transcript, resumeText } = useInterviewStore.getState();
    work.current?.abort();
    mediaAllowed.current = false;
    stopVoice();
    stopDevices();
    if (!transcript.some((turn) => turn.role === "user")) {
      setEndedWithoutReport(true);
      setState("COMPLETED", true);
      return;
    }
    reportPending.current = true;
    const controller = new AbortController();
    work.current = controller;
    setNotice("");
    setState("COMPLETING", true);
    setState("REPORT_GENERATING", true);
    try {
      const response = await jsonPost("/api/report", { jobTitle, resume: resumeText.slice(0, 18000), transcript }, controller.signal);
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.error || "Report generation failed.");
      if (data.rateLimit) setRateLimit(data.rateLimit);
      sessionStorage.setItem("ai-hr-report", JSON.stringify(data));
      setState("COMPLETED", true);
      router.push("/report");
    } catch (reason) {
      if (!controller.signal.aborted) failure(reason, "Report generation failed.", "report");
    } finally {
      if (work.current === controller) work.current = null;
      reportPending.current = false;
    }
  }, [failure, router, setRateLimit, setState, stopDevices, stopVoice]);

  const speak = useCallback((text: string, terminal = false) => {
    stopVoice();
    if (!interviewerAudioRef.current) {
      if (terminal) void finishInterview();
      else setState("LISTENING", true);
      return;
    }

    const controller = new AbortController();
    voice.current = controller;
    setState("SPEAKING", true);
    let fellBack = false;
    const finish = () => {
      if (controller.signal.aborted) return;
      stopVoice();
      if (terminal) void finishInterview();
      else setState("LISTENING", true);
    };
    const unavailable = () => {
      if (controller.signal.aborted) return;
      setNotice("Voice playback is unavailable. You can read or replay the question.");
      finish();
    };
    voiceFinish.current = finish;

    const browserVoice = () => {
      if (controller.signal.aborted || fellBack) return;
      fellBack = true;
      const playing = audio.current;
      if (playing) {
        playing.node.onended = null;
        playing.node.onerror = null;
        playing.node.pause();
        URL.revokeObjectURL(playing.url);
        audio.current = null;
        stopMeter();
      }
      const utterance = createDeviceUtterance(text, true);
      if (!utterance) { unavailable(); return; }
      utterance.onend = finish;
      utterance.onerror = unavailable;
      window.clearTimeout(voiceTimer.current);
      voiceTimer.current = window.setTimeout(unavailable, Math.max(12000, text.length * 110));
      window.speechSynthesis.speak(utterance);
    };

    void (async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]);
        const response = await jsonPost("/api/speech", { text }, signal);
        if (!response.ok) { browserVoice(); return; }
        const speechLimit = readGroqRateLimit(response.headers);
        if (speechLimit) setRateLimit(speechLimit);
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        const node = new Audio(url) as HTMLAudioElement & { captureStream?: () => MediaStream };
        audio.current = { node, url };
        node.onended = finish;
        node.onerror = browserVoice;
        voiceTimer.current = window.setTimeout(browserVoice, Math.max(18000, text.length * 140));
        await node.play();
        if (!controller.signal.aborted && !fellBack && node.captureStream) {
          try { startMeter(node.captureStream()); } catch { /* Voice playback can run without metering. */ }
        }
      } catch {
        browserVoice();
      }
    })();
  }, [finishInterview, setRateLimit, setState, startMeter, stopMeter, stopVoice]);

  const toggleInterviewerAudio = () => {
    const next = !interviewerAudioRef.current;
    interviewerAudioRef.current = next;
    setInterviewerAudio(next);
    if (!next) voiceFinish.current?.();
  };

  const replayQuestion = () => {
    const { state, transcript } = useInterviewStore.getState();
    if (state !== "LISTENING" || recorder.current) return;
    const latest = [...transcript].reverse().find((turn) => turn.role === "assistant");
    if (latest) {
      interviewerAudioRef.current = true;
      setInterviewerAudio(true);
      speak(latest.content);
    }
  };

  const callInterviewer = useCallback(async (messages: TranscriptTurn[]) => {
    if (work.current) return;
    const controller = new AbortController();
    work.current = controller;
    const { resumeText, interestLevel } = useInterviewStore.getState();
    setNotice("");
    setRetry(null);
    setState(messages.length ? "THINKING" : "GREETING", true);
    try {
      const response = await jsonPost("/api/interview", {
        resume: resumeText.slice(0, 18000), jobTitle, messages: messages.slice(-50), currentInterest: interestLevel,
      }, controller.signal);
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.error || "The interviewer is unavailable.");
      if (data.rateLimit) setRateLimit(data.rateLimit);
      const nextInterest = Math.max(0, Math.min(100, Math.round(data.interestLevel)));
      setInterestLevel(nextInterest);
      addTurn({ role: "assistant", content: data.spokenResponse });
      speak(data.spokenResponse, data.shouldEnd || nextInterest <= 5);
    } catch (reason) {
      if (!controller.signal.aborted) failure(reason, "The interviewer is unavailable.", "turn");
    } finally {
      if (work.current === controller) work.current = null;
    }
  }, [addTurn, failure, setInterestLevel, setRateLimit, setState, speak]);

  useEffect(() => {
    if (!seatEntered || !store.startedAt || store.state === "COMPLETED" || store.state === "REPORT_GENERATING") return;
    const startedAt = store.startedAt;
    const tick = () => {
      const remaining = Math.max(0, duration - Math.floor((Date.now() - startedAt) / 1000));
      setSecondsRemaining(remaining);
      if (remaining === 0 && !timedOut.current) {
        timedOut.current = true;
        setNotice("The ten-minute interview window has ended.");
        void finishInterview();
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [finishInterview, seatEntered, store.startedAt, store.state]);

  const requestCamera = async () => {
    if (!mediaAllowed.current || cameraPending.current) return;
    if (cameraRef.current) {
      cameraRef.current.getTracks().forEach((track) => track.stop());
      cameraRef.current = null;
      setCamera(null);
      return;
    }
    cameraPending.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false });
      if (!mediaAllowed.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      cameraRef.current = stream;
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (cameraRef.current === stream) { cameraRef.current = null; setCamera(null); }
        };
      });
      setCameraBlocked(false);
      setCamera(stream);
    } catch {
      setCameraBlocked(true);
      setNotice("Camera access is unavailable. You can continue with the camera off.");
    } finally { cameraPending.current = false; }
  };

  const requestMic = async () => {
    if (!mediaAllowed.current || micPending.current) return null;
    if (micRef.current?.getAudioTracks().some((track) => track.readyState === "live")) return micRef.current;
    micPending.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!mediaAllowed.current) { stream.getTracks().forEach((track) => track.stop()); return null; }
      micRef.current = stream;
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => { if (micRef.current === stream) setMicStatus("off"); };
      });
      setMicStatus("ready");
      return stream;
    } catch {
      setMicStatus("blocked");
      setNotice("Microphone access is unavailable. You can answer by typing.");
      return null;
    } finally { micPending.current = false; }
  };

  const testMic = async () => {
    const stream = await requestMic();
    if (!stream) return;
    // Complete the permission check without leaving the microphone open during preparation.
    stream.getTracks().forEach((track) => track.stop());
    micRef.current = null;
  };

  const submitAnswer = (raw: string) => {
    const answer = raw.trim().slice(0, 6000);
    const { state, transcript } = useInterviewStore.getState();
    if (!answer || work.current || recorder.current || !["LISTENING", "TRANSCRIBING"].includes(state)) return false;
    const turn = { role: "user", content: answer } as const;
    addTurn(turn);
    void callInterviewer([...transcript, turn]);
    return true;
  };

  const recordAnswer = async () => {
    if (recorder.current?.state === "recording") { recorder.current.stop(); return; }
    if (recorder.current || work.current || useInterviewStore.getState().state !== "LISTENING") return;
    if (!window.MediaRecorder) { setNotice("This browser cannot record audio. Use the typed answer option."); return; }
    const stream = await requestMic();
    if (!stream || useInterviewStore.getState().state !== "LISTENING") return;
    try {
      const mimeType = formats.find((format) => MediaRecorder.isTypeSupported(format));
      const capture = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.current = capture;
      capture.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      capture.onerror = () => {
        stopDevices();
        setNotice("Audio recording stopped unexpectedly. You can retry or type your answer.");
      };
      capture.onstop = async () => {
        recorder.current = null;
        setRecording(false);
        stopMeter();
        stream.getTracks().forEach((track) => track.stop());
        micRef.current = null;
        const blob = new Blob(chunks, { type: capture.mimeType });
        if (blob.size < 900) { setNotice("No speech was captured. Try again or type your answer."); return; }
        const controller = new AbortController();
        work.current = controller;
        setState("TRANSCRIBING", true);
        const form = new FormData();
        const extension = capture.mimeType.includes("mp4") ? "m4a" : capture.mimeType.includes("ogg") ? "ogg" : "webm";
        form.append("audio", blob, `answer.${extension}`);
        try {
          const response = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
          const data = await response.json();
          if (controller.signal.aborted) return;
          if (!response.ok) throw new Error(data.error || "Transcription failed.");
          if (data.rateLimit) setRateLimit(data.rateLimit);
          work.current = null;
          if (!submitAnswer(data.text)) setState("LISTENING", true);
        } catch (reason) {
          if (!controller.signal.aborted) failure(reason, "Transcription failed.", "answer");
        } finally { if (work.current === controller) work.current = null; }
      };
      capture.start();
      setRecording(true);
      setNotice("");
      try { startMeter(stream); } catch { /* Recording can continue without metering. */ }
    } catch {
      recorder.current = null;
      stream.getTracks().forEach((track) => track.stop());
      micRef.current = null;
      setNotice("Audio recording could not start. You can type your answer.");
    }
  };

  const upload = async (file?: File) => {
    if (!file || work.current) return;
    if (file.size > 5 * 1024 * 1024) { setNotice("Choose a PDF, DOCX or TXT file under 5 MB."); return; }
    const controller = new AbortController();
    work.current = controller;
    setNotice("");
    setState("RESUME_UPLOADING", true);
    const form = new FormData();
    form.append("resume", file);
    try {
      setState("RESUME_PROCESSING", true);
      const response = await fetch("/api/resume", { method: "POST", body: form, signal: controller.signal });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.error || "Resume processing failed.");
      if (data.rateLimit) setRateLimit(data.rateLimit);
      setResume(file.name, data.text);
      setState("READY", true);
      if (data.warning) setNotice(data.warning);
    } catch (reason) {
      if (!controller.signal.aborted) failure(reason, "Resume processing failed.", "resume");
    } finally { if (work.current === controller) work.current = null; }
  };

  const newInterview = () => {
    work.current?.abort();
    work.current = null;
    reportPending.current = false;
    stopVoice();
    stopDevices();
    setEndedWithoutReport(false);
    setSeatEntered(false);
    setRetry(null);
    setNotice("");
    mediaAllowed.current = false;
    store.reset();
    sessionStorage.removeItem("ai-hr-report");
  };

  const enterSeat = () => {
    if (seatEntered || !store.resumeText) return;
    setSeatEntered(true);
    timedOut.current = false;
    setNotice("");
    if (!store.startedAt || store.state === "COMPLETED") {
      sessionStorage.removeItem("ai-hr-report");
      beginSession();
      void callInterviewer([]);
    } else if (store.transcript.at(-1)?.role === "assistant") {
      setState("LISTENING", true);
    } else {
      void callInterviewer(store.transcript);
    }
  };

  const recover = () => {
    if (retry === "report") void finishInterview();
    else if (retry === "turn") void callInterviewer(useInterviewStore.getState().transcript);
    else setState("LISTENING", true);
  };

  return {
    store, seatEntered, camera, cameraBlocked, micStatus, recording, notice, setNotice, retry,
    secondsRemaining, level: audioMeter.level, endedWithoutReport, allowMedia, requestCamera, testMic,
    recordAnswer, upload, enterSeat, submitAnswer, recover, finishInterview, newInterview,
    interviewerAudio, toggleInterviewerAudio, replayQuestion,
  };
}
