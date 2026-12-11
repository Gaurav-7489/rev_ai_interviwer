"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createDeviceUtterance } from "@/lib/device-speech";
import { saveReport, clearReport } from "@/lib/session-report";
import { localInterviewReply, localReport } from "@/lib/interview-fallback";
import { readGroqRateLimit } from "@/lib/groq-rate-limit";
import { type TranscriptTurn, useInterviewStore } from "@/store/interview";
import { useAudioMeter } from "./use-audio-meter";

export const jobTitle = "Junior Software Developer";
const duration = 600;
// Hands-free turn taking: stop after this much quiet once the candidate has spoken.
const endOfTurnSilenceMs = 2300;
const minSpeechMs = 300;
const noSpeechTimeoutMs = 30000;
const maxAnswerMs = 150000;
// Playing this short silent WAV in the Start/Replay click unlocks the same
// audio element for the voice response on browsers with per-element autoplay.
const silentAudio = "data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA";
const formats = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
type Retry = "turn" | "report" | "answer" | "resume";

// Whisper tends to invent these from silence or background noise.
function isNoise(text: string) {
  return !text || /^(thank you|thanks|thanks for watching|you|bye|okay|uh|um|hmm|\.|\s)*[.!?]*$/i.test(text.trim());
}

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
  const [mediaOn, setMediaOn] = useState(false);
  const [handsFree, setHandsFree] = useState(true);
  const [typing, setTyping] = useState(false);
  const [hearing, setHearing] = useState(false);
  const vad = useRef<(() => void) | null>(null);
  const heldAtTurn = useRef(-1);
  const recordRef = useRef<(auto?: boolean) => Promise<void>>(async () => {});
  const cameraRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const mediaAllowed = useRef(false);
  const mediaVersion = useRef(0);
  const listeningVersion = useRef(0);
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
  const audioNode = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const voiceCache = useRef<{ text: string; blob: Blob } | null>(null);
  const voiceBlocked = useRef(false);
  const deviceVoice = useRef<SpeechSynthesisUtterance | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const audioMeter = useAudioMeter();
  const { start: startMeter, stop: stopMeter } = audioMeter;

  const stopAudio = useCallback(() => {
    const node = audioNode.current;
    if (node) {
      node.onended = null;
      node.onerror = null;
      node.pause();
      node.removeAttribute("src");
      node.load();
    }
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
    stopMeter();
  }, [stopMeter]);

  const enablePlayback = () => {
    if (!interviewerAudioRef.current) return;
    const node = audioNode.current ?? new Audio();
    audioNode.current = node;
    node.setAttribute("src", silentAudio);
    void node.play().catch(() => {});
  };

  const stopVoice = useCallback(() => {
    voice.current?.abort();
    voice.current = null;
    voiceFinish.current = null;
    window.clearTimeout(voiceTimer.current);
    if (deviceVoice.current) {
      deviceVoice.current.onend = null;
      deviceVoice.current.onerror = null;
      deviceVoice.current.onstart = null;
      deviceVoice.current = null;
      window.speechSynthesis?.cancel();
    }
    stopAudio();
    setVoicePlaying(false);
  }, [stopAudio]);

  const stopVad = useCallback(() => {
    vad.current?.();
    vad.current = null;
    setHearing(false);
  }, []);

  const stopDevices = useCallback(() => {
    mediaVersion.current += 1;
    listeningVersion.current += 1;
    stopVad();
    if (recorder.current) {
      recorder.current.onstop = null;
      recorder.current.onerror = null;
      recorder.current.ondataavailable = null;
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
  }, [stopMeter, stopVad]);

  /** Drops an in-progress recording without sending it. */
  const abortRecording = useCallback(() => {
    listeningVersion.current += 1;
    const capture = recorder.current;
    if (!capture) return;
    stopVad();
    capture.onstop = null;
    capture.ondataavailable = null;
    capture.onerror = null;
    if (capture.state !== "inactive") capture.stop();
    recorder.current = null;
    micRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current = null;
    setRecording(false);
    stopMeter();
  }, [stopMeter, stopVad]);

  useEffect(() => () => {
    work.current?.abort();
    mediaAllowed.current = false;
    stopVoice();
    stopDevices();
  }, [stopDevices, stopVoice]);

  const allowMedia = (allowed: boolean) => {
    mediaAllowed.current = allowed;
    setMediaOn(allowed);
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
      // The server always returns a report. If the request itself fails, a transcript-only report is saved instead.
      let report: unknown = null;
      try {
        const response = await jsonPost("/api/report", { jobTitle, resume: resumeText.slice(0, 18000), transcript }, controller.signal);
        const data = await response.json().catch(() => null);
        if (response.ok && data && typeof data === "object" && !("error" in data)) {
          report = data;
          if ("rateLimit" in data && data.rateLimit) setRateLimit(data.rateLimit);
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (controller.signal.aborted) return;
      saveReport(report ?? localReport(jobTitle, transcript));
      setState("COMPLETED", true);
      router.push("/report");
    } finally {
      if (work.current === controller) work.current = null;
      reportPending.current = false;
    }
  }, [router, setRateLimit, setState, stopDevices, stopVoice]);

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
      stopAudio();
      const utterance = createDeviceUtterance(text, true);
      if (!utterance) { unavailable(); return; }
      deviceVoice.current = utterance;
      utterance.onstart = () => {
        setVoicePlaying(true);
        window.clearTimeout(voiceTimer.current);
        voiceTimer.current = window.setTimeout(unavailable, Math.max(12000, text.length * 120));
      };
      utterance.onend = finish;
      utterance.onerror = unavailable;
      window.clearTimeout(voiceTimer.current);
      voiceTimer.current = window.setTimeout(unavailable, 4000);
      window.speechSynthesis.speak(utterance);
    };

    void (async () => {
      try {
        let blob = voiceCache.current?.text === text ? voiceCache.current.blob : null;
        if (!blob) {
          if (voiceBlocked.current) { browserVoice(); return; }
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8500)]);
          const response = await jsonPost("/api/speech", { text }, signal);
          if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) {
            // Stop asking for AI voice in this session only when it cannot work at all (terms not accepted, or no provider).
            if (response.status === 428 || response.headers.get("x-voice-block") === "session") voiceBlocked.current = true;
            browserVoice();
            return;
          }
          const speechLimit = readGroqRateLimit(response.headers);
          if (speechLimit) setRateLimit(speechLimit);
          blob = await response.blob();
          if (controller.signal.aborted) return;
          voiceCache.current = { text, blob };
        }

        const node = (audioNode.current ?? new Audio()) as HTMLAudioElement & { captureStream?: () => MediaStream };
        audioNode.current = node;
        const url = URL.createObjectURL(blob);
        audioUrl.current = url;
        node.src = url;
        node.onended = finish;
        node.onerror = browserVoice;
        voiceTimer.current = window.setTimeout(browserVoice, Math.max(15000, text.length * 140));
        await node.play();
        if (controller.signal.aborted || fellBack) return;
        setVoicePlaying(true);
        if (node.captureStream) {
          try { startMeter(node.captureStream()); } catch { /* Voice playback can run without metering. */ }
        }
      } catch {
        browserVoice();
      }
    })();
  }, [finishInterview, setRateLimit, setState, startMeter, stopAudio, stopVoice]);

  const toggleInterviewerAudio = () => {
    const next = !interviewerAudioRef.current;
    interviewerAudioRef.current = next;
    setInterviewerAudio(next);
    if (!next) voiceFinish.current?.();
    else enablePlayback();
  };

  const replayQuestion = () => {
    const { state, transcript } = useInterviewStore.getState();
    if (state !== "LISTENING") return;
    abortRecording();
    heldAtTurn.current = -1;
    const latest = [...transcript].reverse().find((turn) => turn.role === "assistant");
    if (latest) {
      interviewerAudioRef.current = true;
      setInterviewerAudio(true);
      enablePlayback();
      speak(latest.content);
    }
  };

  const callInterviewer = useCallback(async (messages: TranscriptTurn[]) => {
    if (work.current) return;
    const controller = new AbortController();
    work.current = controller;
    const { resumeText, interestLevel, startedAt } = useInterviewStore.getState();
    const elapsedSeconds = startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
    setNotice("");
    setRetry(null);
    setState(messages.length ? "THINKING" : "GREETING", true);
    try {
      let reply: { spokenResponse: string; interestLevel: number; shouldEnd: boolean } | null = null;
      try {
        const response = await jsonPost("/api/interview", {
          resume: resumeText.slice(0, 18000), jobTitle, messages: messages.slice(-50), currentInterest: interestLevel, elapsedSeconds,
        }, controller.signal);
        const data = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (response.ok && data && typeof data.spokenResponse === "string" && data.spokenResponse.trim()) {
          if (data.rateLimit) setRateLimit(data.rateLimit);
          reply = data;
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      // The server always answers, but a dropped connection must not stop the interview: continue with a scripted question.
      const next = reply ?? localInterviewReply(messages, elapsedSeconds, interestLevel);
      const nextInterest = Math.max(0, Math.min(100, Math.round(Number(next.interestLevel) || 0)));
      setInterestLevel(nextInterest);
      addTurn({ role: "assistant", content: next.spokenResponse });
      speak(next.spokenResponse, Boolean(next.shouldEnd) || nextInterest <= 5);
    } finally {
      if (work.current === controller) work.current = null;
    }
  }, [addTurn, setInterestLevel, setRateLimit, setState, speak]);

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
    const version = mediaVersion.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false });
      if (!mediaAllowed.current || version !== mediaVersion.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      cameraRef.current = stream;
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (cameraRef.current === stream) { cameraRef.current = null; setCamera(null); }
        };
      });
      setCameraBlocked(false);
      setCamera(stream);
    } catch {
      if (version !== mediaVersion.current) return;
      setCameraBlocked(true);
      setNotice("Camera access is unavailable. You can continue with the camera off.");
    } finally { cameraPending.current = false; }
  };

  const requestMic = async () => {
    if (!mediaAllowed.current || micPending.current) return null;
    if (micRef.current?.getAudioTracks().some((track) => track.readyState === "live")) return micRef.current;
    micPending.current = true;
    const version = mediaVersion.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!mediaAllowed.current || version !== mediaVersion.current) { stream.getTracks().forEach((track) => track.stop()); return null; }
      micRef.current = stream;
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => { if (micRef.current === stream) setMicStatus("off"); };
      });
      setMicStatus("ready");
      return stream;
    } catch {
      if (version !== mediaVersion.current) return null;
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
    if (!answer || work.current || !["LISTENING", "TRANSCRIBING"].includes(state)) return false;
    abortRecording();
    const turn = { role: "user", content: answer } as const;
    addTurn(turn);
    void callInterviewer([...transcript, turn]);
    return true;
  };

  /** Listens to the open mic and ends the answer after the candidate stops talking. */
  const watchForEndOfTurn = (stream: MediaStream, capture: MediaRecorder) => {
    stopVad();
    if (!window.AudioContext) return;
    let context: AudioContext;
    try { context = new AudioContext(); } catch { return; }
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    // A long buffer means a busy main thread (3D scene, slow device) can't skip past speech between checks.
    analyser.fftSize = 32768;
    source.connect(analyser);
    void context.resume().catch(() => {});
    const samples = new Float32Array(analyser.fftSize);
    const frameSize = Math.max(1, Math.round(context.sampleRate * 0.02));
    const started = performance.now();
    const calibration: number[] = [];
    let previous = started;
    let speechMs = 0;
    let lastVoice = 0;
    let heard = false;
    const timer = window.setInterval(() => {
      if (recorder.current !== capture || capture.state !== "recording") { stopVad(); return; }
      const now = performance.now();
      const elapsed = now - started;
      const sinceLast = Math.min(now - previous, (samples.length / context.sampleRate) * 1000);
      previous = now;
      analyser.getFloatTimeDomainData(samples);
      // Split only the audio that arrived since the last check into 20 ms frames.
      const fresh = Math.min(samples.length, Math.round((sinceLast / 1000) * context.sampleRate));
      const frames: number[] = [];
      for (let end = samples.length; end - frameSize >= samples.length - fresh; end -= frameSize) {
        let energy = 0;
        for (let index = end - frameSize; index < end; index += 1) energy += samples[index] * samples[index];
        frames.push(Math.sqrt(energy / frameSize));
      }
      if (elapsed < 450) { calibration.push(...frames); return; }
      const sorted = [...calibration].sort((a, b) => a - b);
      const floor = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0.004;
      const threshold = Math.min(0.06, Math.max(0.012, floor * 3));
      // frames[0] is the newest frame.
      const newestVoiced = frames.findIndex((level) => level > threshold);
      const voicedMs = frames.filter((level) => level > threshold).length * 20;
      if (voicedMs) {
        speechMs += voicedMs;
        lastVoice = now - newestVoiced * 20;
        if (!heard && speechMs >= minSpeechMs) { heard = true; setHearing(true); }
      } else if (!heard) {
        speechMs = Math.max(0, speechMs - sinceLast / 2);
      }
      if ((heard && now - lastVoice > endOfTurnSilenceMs) || elapsed > maxAnswerMs) {
        stopVad();
        capture.stop();
      } else if (!heard && elapsed > noSpeechTimeoutMs) {
        heldAtTurn.current = useInterviewStore.getState().transcript.length;
        abortRecording();
        setNotice("I didn't hear anything. Press Answer when you're ready, or type your answer.");
      }
    }, 100);
    vad.current = () => {
      window.clearInterval(timer);
      source.disconnect();
      analyser.disconnect();
      void context.close().catch(() => {});
    };
  };

  const recordAnswer = async (auto = false) => {
    if (recorder.current?.state === "recording") { if (!auto) recorder.current.stop(); return; }
    if (recorder.current || work.current || useInterviewStore.getState().state !== "LISTENING") return;
    if (!window.MediaRecorder) { setNotice("This browser cannot record audio. Use the typed answer option."); return; }
    const version = listeningVersion.current;
    const stream = await requestMic();
    if (!stream) return;
    if (version !== listeningVersion.current || useInterviewStore.getState().state !== "LISTENING") {
      stream.getTracks().forEach((track) => track.stop());
      if (micRef.current === stream) micRef.current = null;
      return;
    }
    try {
      const mimeType = formats.find((format) => MediaRecorder.isTypeSupported(format));
      const capture = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      let failed = false;
      // Releases only this recording and its microphone. The camera and the rest of the session keep running.
      const release = () => {
        stopVad();
        if (capture.state !== "inactive") { try { capture.stop(); } catch { /* Already stopping. */ } }
        if (recorder.current === capture) recorder.current = null;
        setRecording(false);
        stopMeter();
        stream.getTracks().forEach((track) => track.stop());
        if (micRef.current === stream) micRef.current = null;
      };
      recorder.current = capture;
      capture.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      capture.onerror = () => {
        if (failed) return;
        failed = true;
        // Hold the mic until the candidate asks again, so a failing device cannot loop.
        heldAtTurn.current = useInterviewStore.getState().transcript.length;
        release();
        setNotice("Audio recording stopped unexpectedly. Select Answer to try again, or type your answer.");
      };
      capture.onstop = async () => {
        if (failed) return;
        release();
        const blob = new Blob(chunks, { type: capture.mimeType || chunks[0]?.type || "" });
        if (blob.size < 900) {
          heldAtTurn.current = useInterviewStore.getState().transcript.length;
          setNotice("No speech was captured. Press Answer to try again, or type your answer.");
          return;
        }
        const controller = new AbortController();
        work.current = controller;
        setState("TRANSCRIBING", true);
        const form = new FormData();
        const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
        form.append("audio", blob, `answer.${extension}`);
        try {
          const response = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
          const data = await response.json().catch(() => ({}));
          if (controller.signal.aborted) return;
          if (data.unavailable) throw new Error(data.error || "Voice transcription is unavailable.");
          const text = typeof data.text === "string" ? data.text.trim() : "";
          if (response.status === 422 || (response.ok && isNoise(text))) {
            work.current = null;
            setNotice("I didn't catch that. Go ahead and answer again.");
            setState("LISTENING", true);
            return;
          }
          if (!response.ok) throw new Error(data.error || "Transcription failed.");
          if (data.rateLimit) setRateLimit(data.rateLimit);
          work.current = null;
          if (!submitAnswer(text)) setState("LISTENING", true);
        } catch (reason) {
          if (!controller.signal.aborted) {
            console.error("Transcription unavailable", reason);
            heldAtTurn.current = useInterviewStore.getState().transcript.length;
            setNotice("Voice transcription is unavailable. Select Type answer to continue.");
            setState("LISTENING", true);
          }
        } finally { if (work.current === controller) work.current = null; }
      };
      capture.start();
      setRecording(true);
      setNotice("");
      try { startMeter(stream); } catch { /* Recording can continue without metering. */ }
      watchForEndOfTurn(stream, capture);
    } catch {
      recorder.current = null;
      stopVad();
      setRecording(false);
      stream.getTracks().forEach((track) => track.stop());
      if (micRef.current === stream) micRef.current = null;
      // Hold the mic so the automatic listener doesn't retry in a loop; the candidate can press Answer or type.
      heldAtTurn.current = useInterviewStore.getState().transcript.length;
      setNotice("Audio recording could not start on this device. Select Answer to try again, or type your answer.");
    }
  };

  useEffect(() => { recordRef.current = recordAnswer; });

  // Open the mic on its own once Maya has finished her question.
  useEffect(() => {
    if (!seatEntered || !handsFree || !mediaOn || typing || store.state !== "LISTENING" || recording) return;
    if (micStatus === "blocked" || heldAtTurn.current === store.transcript.length) return;
    const timer = window.setTimeout(() => {
      if (useInterviewStore.getState().state === "LISTENING" && !recorder.current && !work.current) void recordRef.current(true);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [handsFree, mediaOn, micStatus, recording, seatEntered, store.state, store.transcript.length, typing]);

  const toggleHandsFree = () => {
    const next = !handsFree;
    setHandsFree(next);
    heldAtTurn.current = -1;
    if (!next) abortRecording();
  };

  const togglePause = () => {
    const { state } = useInterviewStore.getState();
    if (state === "PAUSED") { heldAtTurn.current = -1; setState("LISTENING", true); }
    else if (state === "LISTENING") { abortRecording(); setState("PAUSED", true); }
  };

  const useTypedAnswers = (enabled: boolean) => {
    setTyping(enabled);
    if (enabled) abortRecording();
  };

  const manualAnswer = () => {
    setTyping(false);
    heldAtTurn.current = -1;
    void recordAnswer(false);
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
    setTyping(false);
    heldAtTurn.current = -1;
    setRetry(null);
    setNotice("");
    mediaAllowed.current = false;
    store.reset();
    clearReport();
  };

  const enterSeat = () => {
    if (seatEntered || !store.resumeText) return;
    enablePlayback();
    setSeatEntered(true);
    timedOut.current = false;
    setNotice("");
    if (!store.startedAt || store.state === "COMPLETED") {
      clearReport();
      beginSession();
      void callInterviewer([]);
    } else if (["COMPLETING", "REPORT_GENERATING"].includes(store.state)) {
      void finishInterview();
    } else if (store.transcript.at(-1)?.role === "assistant") {
      setState("LISTENING", true);
    } else {
      void callInterviewer(store.transcript);
    }
  };

  const recover = () => {
    heldAtTurn.current = -1;
    if (retry === "report") void finishInterview();
    else if (retry === "turn") void callInterviewer(useInterviewStore.getState().transcript);
    else setState("LISTENING", true);
  };

  return {
    store, seatEntered, camera, cameraBlocked, micStatus, recording, notice, setNotice, retry, voicePlaying,
    secondsRemaining, level: audioMeter.level, endedWithoutReport, allowMedia, requestCamera, testMic,
    recordAnswer: manualAnswer, upload, enterSeat, submitAnswer, recover, finishInterview, newInterview,
    interviewerAudio, toggleInterviewerAudio, replayQuestion, handsFree, toggleHandsFree, togglePause, hearing, useTypedAnswers,
  };
}
