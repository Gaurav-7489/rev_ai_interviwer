"use client";

import dynamic from "next/dynamic";
import { Camera, CameraOff, Captions, CircleStop, Clock3, Cloud, FileText, Gauge, LoaderCircle, Mic, MicOff, Pause, Play, Send, Settings2, Volume2 } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useInterviewStore } from "@/store/interview";
import { readGroqRateLimit } from "@/lib/groq-rate-limit";

const InterviewRoom3D = dynamic(() => import("@/components/InterviewRoom3D").then((m) => m.InterviewRoom3D), { ssr: false });

const stateLabels: Record<string, string> = {
  IDLE: "Submit your resume",
  RESUME_UPLOADING: "Uploading resume",
  RESUME_PROCESSING: "Reviewing your resume",
  READY: "Ready to interview",
  GREETING: "Preparing your welcome",
  LISTENING: "Listening",
  TRANSCRIBING: "Transcribing your answer",
  THINKING: "Considering your answer",
  SPEAKING: "AI interviewer is speaking",
  PAUSED: "Interview paused",
  RECONNECTING: "Reconnecting",
  COMPLETING: "Concluding interview",
  REPORT_GENERATING: "Preparing your report",
  COMPLETED: "Interview complete",
  ERROR: "Attention needed",
};

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch { return false; }
}

function parseResetSeconds(value: string | null) {
  if (!value) return null;
  let seconds = 0;
  const units: Record<string, number> = { d: 86400, h: 3600, m: 60, s: 1, ms: .001 };
  for (const match of value.matchAll(/([\d.]+)(ms|d|h|m|s)/g)) seconds += Number(match[1]) * units[match[2]];
  return seconds || null;
}

function resetCountdown(value: string | null, observedAt: number, now: number) {
  const originalSeconds = parseResetSeconds(value);
  if (originalSeconds === null) return "not reported";
  const seconds = Math.max(0, Math.ceil(originalSeconds - (now - observedAt) / 1000));
  if (seconds === 0) return "now";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export default function InterviewPage() {
  const { state, resumeText, resumeName, transcript, startedAt, interestLevel, rateLimit, error, setState, setResume, addTurn, beginSession, setInterestLevel, setRateLimit, setError } = useInterviewStore();
  const router = useRouter();
  const [consentOpen, setConsentOpen] = useState(true);
  const [mediaConsent, setMediaConsent] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [realisticMode, setRealisticMode] = useState(true);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(600);
  const [quotaClock, setQuotaClock] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceRequestRef = useRef<AbortController | null>(null);
  const terminationStartedRef = useRef(false);
  const reportStartedRef = useRef(false);
  const active = ["GREETING", "LISTENING", "TRANSCRIBING", "THINKING", "SPEAKING", "PAUSED", "RECONNECTING"].includes(state);

  useEffect(() => { const frame = requestAnimationFrame(() => setFallback(!supportsWebGL())); return () => cancelAnimationFrame(frame); }, []);
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    voiceRequestRef.current?.abort();
    voiceAudioRef.current?.pause();
  }, []);
  useEffect(() => {
    const video = videoRef.current;
    const tracks = streamRef.current?.getVideoTracks() ?? [];
    if (!video || !cameraOn || tracks.length === 0) {
      if (video) video.srcObject = null;
      return;
    }
    const previewStream = new MediaStream(tracks);
    video.srcObject = previewStream;
    tracks.forEach((track) => { track.onended = () => setCameraOn(false); });
    void video.play().catch(() => setNotice("The camera connected but preview playback was blocked. Tap the camera button to retry."));
  }, [cameraOn]);
  useEffect(() => {
    if (!rateLimit) return;
    const timer = window.setInterval(() => setQuotaClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [rateLimit]);

  const finishInterview = useCallback(async () => {
    if (reportStartedRef.current) return;
    const currentTranscript = useInterviewStore.getState().transcript;
    if (currentTranscript.length < 2) { setNotice("Complete at least one question and answer before generating a report."); return; }
    reportStartedRef.current = true;
    window.speechSynthesis?.cancel();
    setState("COMPLETING", true);
    setState("REPORT_GENERATING", true);
    try {
      const response = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobTitle: "Junior Software Developer", resume: resumeText, transcript: currentTranscript }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Report generation failed");
      if (data.rateLimit) setRateLimit(data.rateLimit);
      sessionStorage.setItem("ai-hr-report", JSON.stringify(data));
      setState("COMPLETED", true);
      router.push("/report");
    } catch (reason) {
      reportStartedRef.current = false;
      setError(reason instanceof Error ? reason.message : "Report generation failed");
    }
  }, [resumeText, router, setError, setRateLimit, setState]);

  const speak = useCallback((text: string, after?: () => void, terminal = false) => {
    voiceRequestRef.current?.abort();
    voiceAudioRef.current?.pause();
    window.speechSynthesis?.cancel();
    const controller = new AbortController();
    voiceRequestRef.current = controller;
    setState("SPEAKING", true);

    const finish = () => {
      setState(terminal ? "COMPLETING" : "LISTENING", true);
      after?.();
    };

    const fallbackToBrowserVoice = () => {
      if (!("speechSynthesis" in window)) {
        setNotice("No voice engine is available. The question remains visible in captions.");
        finish();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = .98;
      utterance.pitch = 1.03;
      const voices = window.speechSynthesis.getVoices();
      utterance.voice = voices.find((voice) => voice.lang.toLowerCase().startsWith("en") && /samantha|zira|female|google uk english/i.test(voice.name))
        ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("en"))
        ?? null;
      utterance.onend = finish;
      utterance.onerror = () => { setNotice("Voice playback was blocked. Check the browser tab is not muted; captions remain available."); finish(); };
      window.speechSynthesis.speak(utterance);
    };

    void fetch("/api/speech", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) {
        const problem = await response.json().catch(() => ({ error: "Groq voice unavailable" }));
        if (problem.error) setNotice(problem.error);
        throw new Error(problem.error || "Groq voice unavailable");
      }
      const speechLimit = readGroqRateLimit(response.headers);
      if (speechLimit) setRateLimit(speechLimit);
      const audioUrl = URL.createObjectURL(await response.blob());
      const audio = new Audio(audioUrl);
      voiceAudioRef.current = audio;
      audio.onended = () => { URL.revokeObjectURL(audioUrl); finish(); };
      audio.onerror = () => { URL.revokeObjectURL(audioUrl); fallbackToBrowserVoice(); };
      await audio.play();
    }).catch((reason) => {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      fallbackToBrowserVoice();
    });
  }, [setRateLimit, setState]);

  const terminateForTime = useCallback(() => {
    if (terminationStartedRef.current || reportStartedRef.current) return;
    terminationStartedRef.current = true;
    const message = "We have reached the ten-minute limit, so I’ll conclude the interview here. Thank you for your time and your responses.";
    addTurn({ role: "assistant", content: message });
    setState("COMPLETING", true);
    speak(message, () => void finishInterview(), true);
  }, [addTurn, finishInterview, setState, speak]);

  useEffect(() => {
    if (!startedAt || !active) return;
    const tick = () => {
      const remaining = Math.max(0, 600 - Math.floor((Date.now() - startedAt) / 1000));
      setSecondsRemaining(remaining);
      if (remaining === 0) terminateForTime();
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [active, startedAt, terminateForTime]);

  const requestCamera = async () => {
    if (!mediaConsent) { setConsentOpen(true); return; }
    if (cameraOn) {
      streamRef.current?.getVideoTracks().forEach((track) => track.stop());
      setCameraOn(false);
      return;
    }
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false });
      const existingAudio = streamRef.current?.getAudioTracks() ?? [];
      streamRef.current = new MediaStream([...videoStream.getVideoTracks(), ...existingAudio]);
      setCameraOn(true);
    } catch { setNotice("Camera access was not granted. You can continue without camera monitoring."); setCameraOn(false); }
  };

  const ensureAudio = async () => {
    if (!mediaConsent) { setConsentOpen(true); return null; }
    const audioTrack = streamRef.current?.getAudioTracks()[0];
    if (audioTrack?.readyState === "live") return new MediaStream([audioTrack]);
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const videos = streamRef.current?.getVideoTracks() ?? [];
      streamRef.current = new MediaStream([...videos, ...audioStream.getAudioTracks()]);
      setMicOn(true);
      return audioStream;
    } catch { setNotice("Microphone access was not granted. Use the typed-answer field instead."); setMicOn(false); return null; }
  };

  const stopRecording = () => recorderRef.current?.state === "recording" && recorderRef.current.stop();

  const startRecording = async () => {
    if (recording) { stopRecording(); return; }
    if (state !== "LISTENING") { setNotice("The microphone becomes available when the interviewer is listening."); return; }
    const stream = await ensureAudio();
    if (!stream) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm" });
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => event.data.size && chunksRef.current.push(event.data);
    recorder.onstop = async () => {
      setRecording(false);
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      if (blob.size < 900) { setNotice("No clear speech was captured. Please try again or type your answer."); return; }
      setState("TRANSCRIBING", true);
      const form = new FormData(); form.append("audio", blob, "answer.webm");
      try {
        const response = await fetch("/api/transcribe", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Transcription failed");
        if (data.rateLimit) setRateLimit(data.rateLimit);
        await submitAnswer(data.text);
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Transcription failed"); }
    };
    recorder.start();
    setRecording(true);
  };

  const uploadResume = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setNotice("That file is larger than 5 MB. Choose a smaller PDF, DOCX, or TXT resume."); return; }
    setState("RESUME_UPLOADING", true);
    const form = new FormData(); form.append("resume", file);
    try {
      setState("RESUME_PROCESSING", true);
      const response = await fetch("/api/resume", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Resume processing failed");
      if (data.rateLimit) setRateLimit(data.rateLimit);
      setResume(file.name, data.text);
      setState("READY", true);
      setNotice(data.profile
        ? `Resume ready${data.profile.name ? ` for ${data.profile.name}` : ""}. You can start when comfortable.`
        : data.warning || "Resume text is ready. Structured AI analysis requires a configured Groq key.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Resume processing failed"); }
  };

  const callInterviewer = async (messages = transcript) => {
    setState("THINKING", true);
    const currentInterest = useInterviewStore.getState().interestLevel;
    const response = await fetch("/api/interview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resume: resumeText, jobTitle: "Junior Software Developer", messages, currentInterest }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The AI interviewer is unavailable");
    if (data.rateLimit) setRateLimit(data.rateLimit);
    const nextInterest = Math.max(0, Math.min(100, Math.round(data.interestLevel)));
    setInterestLevel(nextInterest);
    addTurn({ role: "assistant", content: data.spokenResponse });
    if (data.shouldEnd || nextInterest <= 5) {
      terminationStartedRef.current = true;
      setState("COMPLETING", true);
      speak(data.spokenResponse, () => void finishInterview(), true);
    }
    else speak(data.spokenResponse);
  };

  const startInterview = async () => {
    if (!privacyConsent) { setConsentOpen(true); return; }
    if (!resumeText) { setNotice("Submit a resume before starting the interview."); return; }
    terminationStartedRef.current = false;
    reportStartedRef.current = false;
    setSecondsRemaining(600);
    beginSession();
    if (mediaConsent && !cameraOn) void requestCamera();
    try { await callInterviewer([]); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not start the interview"); }
  };

  const submitAnswer = async (answer: string) => {
    const clean = answer.trim(); if (!clean) return;
    const next = [...transcript, { role: "user" as const, content: clean }];
    addTurn({ role: "user", content: clean }); setTypedAnswer("");
    try { await callInterviewer(next); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not continue the interview"); }
  };

  const handleTyped = (event: FormEvent) => { event.preventDefault(); void submitAnswer(typedAnswer); };
  const latestAssistant = [...transcript].reverse().find((turn) => turn.role === "assistant")?.content;
  const latestCandidate = [...transcript].reverse().find((turn) => turn.role === "user")?.content;
  const timeLabel = `${String(Math.floor(secondsRemaining / 60)).padStart(2, "0")}:${String(secondsRemaining % 60).padStart(2, "0")}`;
  const canStart = state === "READY" || state === "ERROR";
  const photoState = state === "RESUME_PROCESSING" || state === "THINKING" ? "reviewing" : state === "SPEAKING" ? "speaking" : "idle";

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">AI <span>HR.</span></div>
        {active && <div className="session-vitals" aria-label="Interview session indicators"><div className="time-vital"><Clock3 size={15} /><span>Time left</span><strong>{timeLabel}</strong></div><div className={`interest-vital ${interestLevel <= 20 ? "low" : ""}`}><Gauge size={15} /><span>Interest</span><strong>{interestLevel}%</strong><i><b style={{ width: `${interestLevel}%` }} /></i></div></div>}
        <div className="status" role="status"><span className={`status-dot ${["THINKING", "TRANSCRIBING", "RECONNECTING"].includes(state) ? "busy" : ""}`} />{stateLabels[state]}</div>
      </header>
      <section className="room" aria-label="Virtual interview room">
        <div className="canvas-wrap">{realisticMode ? <div className={`photo-stage ${photoState}`} role="img" aria-label={`Photorealistic female HR interviewer ${photoState === "reviewing" ? "reviewing the candidate resume" : photoState === "speaking" ? "speaking with a natural hand gesture" : "listening attentively"}`}><div className="photo-layer photo-idle" /><div className="photo-layer photo-speaking" /><div className="photo-layer photo-reviewing" /></div> : <InterviewRoom3D state={state} fallback={fallback} />}</div>
        {realisticMode && state === "SPEAKING" && <div className="speaking-chip" aria-hidden="true"><i /><i /><i /><span>AI HR is speaking</span></div>}
        <aside className="quota-panel" aria-label="Groq API rate limits"><header><Cloud size={14} /><strong>Groq limits</strong><span>{rateLimit ? "Live" : "Waiting"}</span></header>{rateLimit ? <><div className="quota-row"><span>Daily requests</span><strong>{rateLimit.remainingRequests === null ? "—" : compactNumber.format(rateLimit.remainingRequests)} / {rateLimit.limitRequests === null ? "—" : compactNumber.format(rateLimit.limitRequests)}</strong><small>Refreshes in {resetCountdown(rateLimit.resetRequests, rateLimit.observedAt, quotaClock || rateLimit.observedAt)}</small></div><div className="quota-row"><span>Minute tokens</span><strong>{rateLimit.remainingTokens === null ? "—" : compactNumber.format(rateLimit.remainingTokens)} / {rateLimit.limitTokens === null ? "—" : compactNumber.format(rateLimit.limitTokens)}</strong><small>Refreshes in {resetCountdown(rateLimit.resetTokens, rateLimit.observedAt, quotaClock || rateLimit.observedAt)}</small></div></> : <p>Usage appears after the first AI request.</p>}<footer>Organization-wide · exact response headers</footer></aside>
        {!active && state !== "RESUME_PROCESSING" && (
          <label className="resume-dock">
            <input className="resume-input" type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={(event) => void uploadResume(event.target.files?.[0])} />
            <span className={`resume-card ${resumeText ? "ready" : ""}`}><strong>{resumeText ? "Resume ready" : "Submit your resume"}</strong><span>{resumeName || "PDF, DOCX or TXT · up to 5 MB"}</span></span>
          </label>
        )}
        {state === "RESUME_PROCESSING" && <div className="reviewing-status" role="status"><LoaderCircle className="animate-spin" size={15} /> Reviewing your resume for relevant questions…</div>}
        {captionsOn && latestAssistant && active && <div className="caption" aria-live="polite">{latestAssistant}</div>}
        {active && !drawerOpen && <aside className="answer-peek" aria-live="polite"><div><span>You · live transcript</span>{state === "TRANSCRIBING" && <LoaderCircle className="animate-spin" size={13} />}</div><p>{recording ? "Listening to your answer…" : state === "TRANSCRIBING" ? "Converting your speech to text…" : latestCandidate || "Your spoken answer will appear here after transcription."}</p></aside>}
        {(error || notice) && <button className="notice" onClick={() => { setNotice(null); setError(null); }} aria-label="Dismiss notice">{error || notice}</button>}
        <div className="candidate-preview">
          <video ref={videoRef} muted playsInline className={cameraOn ? "" : "camera-hidden"} />
          {!cameraOn && <div className="camera-off"><CameraOff size={30} strokeWidth={1.5} /></div>}
          <small>You</small>
        </div>
        {drawerOpen && <aside className="transcript-drawer"><h2>Live transcript</h2>{transcript.length ? transcript.map((turn, index) => <p key={index}><strong>{turn.role === "assistant" ? "AI HR" : "You"}:</strong> {turn.content}</p>) : <p>Your transcript will appear here after the interview begins.</p>}<form className="answer-form" onSubmit={handleTyped}><input value={typedAnswer} onChange={(e) => setTypedAnswer(e.target.value)} placeholder="Type an accessible answer" aria-label="Typed answer" disabled={!active || state === "SPEAKING"} /><button aria-label="Send typed answer" disabled={!typedAnswer.trim()}><Send size={16} /></button></form></aside>}
        <nav className="controls" aria-label="Interview controls">
          <button className={`icon-button ${recording ? "off" : ""}`} onClick={() => void startRecording()} aria-label={recording ? "Stop recording answer" : "Record answer"}>{state === "TRANSCRIBING" ? <LoaderCircle className="animate-spin" size={19} /> : recording ? <CircleStop size={19} /> : micOn ? <Mic size={19} /> : <MicOff size={19} />}<span>{recording ? "Stop" : "Answer"}</span></button>
          <button className={`icon-button ${!cameraOn ? "off" : ""}`} onClick={() => void requestCamera()} aria-label={cameraOn ? "Turn camera off" : "Turn camera on"}>{cameraOn ? <Camera size={19} /> : <CameraOff size={19} />}<span>Camera</span></button>
          <button className="icon-button" onClick={() => setDrawerOpen(!drawerOpen)} aria-label="Open transcript and typed answers"><FileText size={19} /><span>Transcript</span></button>
          <button className={`icon-button ${!captionsOn ? "off" : ""}`} onClick={() => setCaptionsOn(!captionsOn)} aria-label="Toggle captions"><Captions size={19} /><span>Captions</span></button>
          {active && <button className="icon-button" onClick={() => state === "PAUSED" ? setState("LISTENING", true) : setState("PAUSED", true)} aria-label={state === "PAUSED" ? "Resume interview" : "Pause interview"}>{state === "PAUSED" ? <Play size={19} /> : <Pause size={19} />}<span>{state === "PAUSED" ? "Resume" : "Pause"}</span></button>}
          {canStart && <button className="primary-button" onClick={() => void startInterview()} disabled={!resumeText}><Volume2 size={16} /> Start interview</button>}
          {active && <button className="primary-button danger" onClick={() => void finishInterview()}><CircleStop size={15} /> End</button>}
          <button className="icon-button" onClick={() => { if (realisticMode) { setRealisticMode(false); setFallback(false); } else setRealisticMode(true); }} aria-label={realisticMode ? "Switch to 3D room" : "Switch to realistic room"}><Settings2 size={18} /><span>{realisticMode ? "3D room" : "Real room"}</span></button>
        </nav>
      </section>
      {consentOpen && <div className="consent" role="dialog" aria-modal="true" aria-labelledby="consent-title"><div className="consent-panel"><h1 id="consent-title">Before we meet</h1><p>AI HR is an automated interviewer. Your resume and transcript may be sent to the configured AI provider to conduct and assess this session. Camera checks stay in your browser, and raw audio or video is not stored by default.</p><div className="consent-options"><label><input type="checkbox" checked={privacyConsent} onChange={(e) => setPrivacyConsent(e.target.checked)} /><span>I understand the AI and data-use notice and consent to resume and transcript processing.</span></label><label><input type="checkbox" checked={mediaConsent} onChange={(e) => setMediaConsent(e.target.checked)} /><span>I allow this site to request microphone and camera access. Camera participation remains optional.</span></label></div><div className="consent-actions"><button className="text-button" onClick={() => { setPrivacyConsent(true); setMediaConsent(false); setConsentOpen(false); }}>Continue with typed answers</button><button className="solid-button" disabled={!privacyConsent} onClick={() => setConsentOpen(false)}>Enter interview room</button></div></div></div>}
    </main>
  );
}
