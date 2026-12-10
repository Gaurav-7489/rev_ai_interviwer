"use client";

import Link from "next/link";
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Camera, CameraOff, Captions, Check, CircleStop, Clock3,
  FileText, Keyboard, LoaderCircle, LockKeyhole, Mic, MicOff, Pause, Play, Send, Settings2, Upload, Volume2, VolumeX, X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Brand } from "@/components/Brand";
import { InterviewDialog } from "@/components/InterviewDialog";
import { RoomBackdrop, type SceneMode } from "@/components/RoomBackdrop";
import { jobTitle, useInterviewSession } from "@/hooks/use-interview-session";
import { useVoiceGuide } from "@/hooks/use-voice-guide";
import type { InterviewState } from "@/lib/interview-machine";

const labels: Record<InterviewState, string> = {
  IDLE: "Ready for setup", RESUME_UPLOADING: "Uploading résumé", RESUME_PROCESSING: "Reading your résumé",
  READY: "Ready to begin", GREETING: "Preparing your welcome", LISTENING: "Your turn",
  TRANSCRIBING: "Transcribing your answer", THINKING: "Preparing the next question", SPEAKING: "Maya is speaking",
  PAUSED: "Interview paused", RECONNECTING: "Reconnecting", COMPLETING: "Ending interview",
  REPORT_GENERATING: "Preparing assessment", COMPLETED: "Interview complete", ERROR: "Action needed",
};

type DialogKind = "settings" | "end" | "media";

const subscribe = () => () => {};
const receptionGuide = "Welcome to AI HR. Prepare your résumé, then start your interview with Maya. You can speak or type your answers.";
const preparationGuide = "Allow résumé processing and upload your file. Check your microphone if you want to speak. The camera is optional.";

function hasReport() {
  try { return Boolean(sessionStorage.getItem("ai-hr-report")); }
  catch { return false; }
}

function CameraPreview({ stream, blocked }: { stream: MediaStream | null; blocked: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const node = video.current;
    if (node) node.srcObject = stream;
    return () => { if (node) node.srcObject = null; };
  }, [stream]);
  return <figure className={`camera-preview ${stream ? "camera-preview--on" : ""}`}>
    <video ref={video} muted playsInline autoPlay hidden={!stream} aria-label="Your local camera preview" />
    {!stream && <CameraOff size={21} strokeWidth={1.4} />}
    <figcaption><i />{stream ? "You · local preview" : blocked ? "Camera unavailable" : "Camera off"}</figcaption>
  </figure>;
}

export default function InterviewPage() {
  const session = useInterviewSession();
  const { say, stop: stopGuide, reading, unavailable } = useVoiceGuide();
  const [guideEnabled, setGuideEnabled] = useState(true);
  const guideEvent = useRef("");
  const { store, seatEntered, camera, recording } = session;
  const { state, transcript, resumeName, resumeText, startedAt, error } = store;
  const [preparing, setPreparing] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [media, setMedia] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [motion, setMotion] = useState(true);
  const [systemReduced, setSystemReduced] = useState(false);
  const [mode, setMode] = useState<SceneMode>("auto");
  const [skipApproach, setSkipApproach] = useState(false);
  const [answer, setAnswer] = useState("");
  const candidateHeading = useRef<HTMLHeadingElement>(null);
  const transcriptScroll = useRef<HTMLDivElement>(null);
  const motionEnabled = motion && !systemReduced && mode !== "still";
  const taskBusy = ["RESUME_UPLOADING", "RESUME_PROCESSING", "GREETING", "THINKING", "TRANSCRIBING", "RECONNECTING", "COMPLETING", "REPORT_GENERATING"].includes(state);
  const completing = seatEntered && ["COMPLETING", "REPORT_GENERATING", "COMPLETED"].includes(state);
  const existingReport = useSyncExternalStore(subscribe, hasReport, () => false);
  const savedReport = state === "COMPLETED" && existingReport;
  const previousSession = Boolean(startedAt && state !== "COMPLETED");
  const turn = [...transcript].reverse().find((item) => item.role === "assistant");
  const candidate = [...transcript].reverse().find((item) => item.role === "user");
  const view = seatEntered ? "interview" : preparing ? "preparation" : "reception";

  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setSystemReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (preparing && !seatEntered) candidateHeading.current?.focus();
  }, [preparing, seatEntered]);

  useEffect(() => {
    const element = transcriptScroll.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [transcript, transcriptOpen]);

  useEffect(() => {
    if (!guideEnabled || recording || state === "SPEAKING" || state === "GREETING" || state === "THINKING") {
      stopGuide();
      return;
    }
    let message = "";
    if (preparing && !seatEntered && state === "READY" && resumeName) {
      message = "Your résumé is ready. Start the interview when you are ready.";
    } else if (seatEntered && state === "PAUSED") {
      message = "Interview paused. Choose resume when you are ready.";
    } else if (seatEntered && state === "REPORT_GENERATING") {
      message = "The interview has ended. Your advisory assessment is being prepared.";
    } else if (seatEntered && state === "COMPLETED" && session.endedWithoutReport) {
      message = "The interview has ended. No assessment was generated because no answer was submitted.";
    }
    if (guideEvent.current === message) return;
    guideEvent.current = message;
    if (message) say(message);
  }, [guideEnabled, preparing, recording, resumeName, say, seatEntered, session.endedWithoutReport, state, stopGuide]);

  const updateMedia = (allowed: boolean) => {
    setMedia(allowed);
    session.allowMedia(allowed);
  };
  const prepare = (skip: boolean) => {
    const image = new Image();
    image.src = "/scenes/studio/still.webp";
    setSkipApproach(skip);
    setPreparing(true);
    if (guideEnabled) say(preparationGuide);
  };
  const answerWithText = (event: FormEvent) => {
    event.preventDefault();
    if (session.submitAnswer(answer)) setAnswer("");
  };
  const controlMedia = (device: "mic" | "camera") => {
    if (!media) { setDialog("media"); return; }
    if (device === "camera") void session.requestCamera();
    else if (seatEntered) { stopGuide(); void session.recordAnswer(); }
    else void session.testMic();
  };
  const restart = () => {
    stopGuide();
    session.newInterview();
    setPreparing(false);
    setSkipApproach(false);
    setMedia(false);
    setPrivacy(false);
    setAnswer("");
    setTranscriptOpen(false);
  };
  const discardSaved = () => {
    store.reset();
    sessionStorage.removeItem("ai-hr-report");
    session.setNotice("");
  };
  const time = `${String(Math.floor(session.secondsRemaining / 60)).padStart(2, "0")}:${String(session.secondsRemaining % 60).padStart(2, "0")}`;

  return (
    <main className={`candidate-shell candidate-shell--${view}`}>
      <header className="candidate-header">
        <Brand />
        <ol className="journey" aria-label="Interview progress">
          <li aria-current={view === "reception" ? "step" : undefined}>Reception</li>
          <li aria-current={view === "preparation" ? "step" : undefined}>Preparation</li>
          <li aria-current={view === "interview" ? "step" : undefined}>Interview</li>
        </ol>
        {seatEntered ? <div className="header-audio">
          <div className="session-time" title="Time remaining"><Clock3 size={15} /><span aria-label={`Time remaining ${time}`}>{time}</span></div>
          <button type="button" className="icon-only" title={session.interviewerAudio ? "Mute Maya" : "Unmute Maya"} aria-label={session.interviewerAudio ? "Mute Maya" : "Unmute Maya"}
            onClick={() => { stopGuide(); if (session.interviewerAudio) setCaptions(true); session.toggleInterviewerAudio(); }}>
            {session.interviewerAudio ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
        </div>
          : <Link className="header-link" href="/admin">HR workspace <ArrowUpRight size={14} /></Link>}
      </header>

      <section className={`candidate-scene candidate-scene--${view}`} aria-label={seatEntered ? "Interview room" : "Candidate onboarding"}>
        <RoomBackdrop view={view} mode={mode} motion={motionEnabled && (!skipApproach || seatEntered)} speechLevel={session.level}
          pose={state === "SPEAKING" ? "speaking" : state === "THINKING" || state === "RESUME_PROCESSING" ? "reviewing" : "idle"} />

        {!preparing && !seatEntered && <div className="reception-copy">
          <p className="eyebrow"><span /> Candidate reception</p>
          <h1>Your interview<br /><em>starts here.</em></h1>
          <p className="hero-description">Prepare your résumé, check your devices, and take your seat when you’re ready.</p>
          <div className="reception-actions">
            {savedReport && <Link className="button button--primary" href="/report">Open assessment <ArrowRight size={17} /></Link>}
            <button className={`button ${savedReport ? "button--outline" : "button--primary"}`} onClick={() => prepare(false)}>
              {previousSession ? "Resume setup" : savedReport ? "Interview setup" : "Enter reception"} <ArrowRight size={17} />
            </button>
            <button className="button button--quiet" onClick={() => prepare(true)}>Skip introduction</button>
            <button className="button button--quiet" type="button" onClick={() => reading ? stopGuide() : say(receptionGuide)}>
              <Volume2 size={16} /> {reading ? "Stop guide" : "Hear instructions"}
            </button>
          </div>
          <div className="reception-role"><ArrowDownRight size={15} /><span>{jobTitle}</span></div>
        </div>}

        {preparing && !seatEntered && <div className="setup-wrap">
          <section className="setup-panel" aria-labelledby="setup-title">
            <button className="button button--quiet back-link" onClick={() => setPreparing(false)}><ArrowLeft size={15} /> Reception</button>
            <p className="eyebrow"><span /> Interview preparation</p>
            <h1 id="setup-title" ref={candidateHeading} tabIndex={-1}>Take a moment.</h1>
            <p className="setup-description">Your résumé helps Maya ask questions relevant to this role.</p>
            <label className={`upload-field ${resumeText ? "upload-field--ready" : ""} ${!privacy || taskBusy ? "upload-field--disabled" : ""}`}>
              <input type="file" aria-label="Upload résumé" accept=".pdf,.docx,.txt" disabled={!privacy || taskBusy || previousSession}
                onChange={(event) => { void session.upload(event.target.files?.[0]); event.target.value = ""; }} />
              <span className="field-icon">{taskBusy ? <LoaderCircle className="spinner" size={19} /> : resumeText ? <Check size={19} /> : <Upload size={19} />}</span>
              <span><strong>{taskBusy ? labels[state] : resumeName || "Upload your résumé"}</strong><small>{resumeText ? "Résumé ready" : "PDF, DOCX or TXT · up to 5 MB"}</small></span>
            </label>
            <div className="consent-inline">
              <label><input type="checkbox" checked={privacy} onChange={(event) => { setPrivacy(event.target.checked); if (!event.target.checked) updateMedia(false); }} />
                <span>I consent to AI processing of my résumé and answers for this interview and its advisory assessment.</span>
              </label>
              <label><input type="checkbox" checked={media} disabled={!privacy} onChange={(event) => updateMedia(event.target.checked)} />
                <span>Allow optional microphone and camera access. Maya listens after each question, and my answer is sent for transcription when I stop talking. Video stays on this device.</span>
              </label>
            </div>
            <div className="device-checks">
              <button className="button button--outline" type="button" disabled={!media} onClick={() => controlMedia("mic")}><Mic size={16} />{session.micStatus === "ready" ? "Mic ready" : session.micStatus === "blocked" ? "Retry mic" : "Check mic"}</button>
              <button className="button button--outline" type="button" disabled={!media} onClick={() => controlMedia("camera")}>{camera ? <Camera size={16} /> : <CameraOff size={16} />}{camera ? "Turn camera off" : "Check camera"}</button>
            </div>
            {(error && !previousSession || session.notice) && <p className="inline-notice" role="status">{error && !previousSession ? error : session.notice}</p>}
            <div className="setup-actions">
              <button className="button button--primary" onClick={() => { stopGuide(); session.enterSeat(); }} disabled={!privacy || !resumeText || taskBusy && !previousSession}>
                {previousSession ? "Resume interview" : "Start interview"} <ArrowRight size={17} />
              </button>
              {resumeText && <button className="button button--quiet" onClick={discardSaved}>{previousSession ? "Discard saved session" : "Remove résumé"}</button>}
            </div>
            <p className="setup-footnote">With the mic on, just talk after each question. Maya sends your answer when you pause. You can also type.</p>
          </section>
        </div>}

        {(seatEntered && !completing || camera) && <CameraPreview stream={camera} blocked={session.cameraBlocked} />}

        {seatEntered && !completing && <>
          <div className="room-status" role="status">
            {taskBusy ? <LoaderCircle size={15} className="spinner" /> : <span className={`status-dot ${recording ? "is-recording" : ""}`} />}
            {recording ? (session.hearing ? "Hearing you. Pause when you're done" : "Listening. Go ahead") : labels[state]}
            {(recording || session.level > .025) && <span className="sound-meter" aria-hidden="true">
              {[.55, .85, 1, .75, .45].map((weight, index) => <i key={index} style={{ height: 3 + session.level * weight * 15 }} />)}
            </span>}
          </div>
          <div className="room-bottom">
            {error ? <section className="session-message" role="alert">
              <p>{error}</p>
              <button className="button button--primary" onClick={session.recover}>{session.retry === "answer" ? "Return to answer" : session.retry === "report" ? "Retry assessment" : "Retry interview turn"}</button>
            </section> : session.notice ? <div className="session-message" role="status"><p>{session.notice}</p><button className="icon-only" aria-label="Dismiss notice" onClick={() => session.setNotice("")}><X size={17} /></button></div> : null}
            {captions && turn && <div className="interviewer-caption">
              <div className="caption-heading"><span>Maya · AI interviewer</span>
                <button type="button" className="icon-only caption-replay" aria-label="Replay question" title="Replay question"
                  onClick={() => { stopGuide(); session.replayQuestion(); }} disabled={state !== "LISTENING"}><Volume2 size={15} /></button>
              </div>
              <p aria-live="polite">{turn.content}</p>
            </div>}
            <nav className="interview-dock" aria-label="Interview controls">
              <button type="button" className="dock-answer" disabled={state !== "LISTENING" && !recording} onClick={() => controlMedia("mic")}>
                {recording ? <Send size={20} /> : <Mic size={20} />}<span>{recording ? "Send now" : "Answer"}</span>
              </button>
              <button type="button" aria-pressed={session.handsFree} title="Open the mic automatically after each question and send when you stop talking"
                onClick={session.toggleHandsFree}>{session.handsFree ? <Mic size={18} /> : <MicOff size={18} />}<span>{session.handsFree ? "Hands-free" : "Push to talk"}</span></button>
              <button type="button" aria-pressed={Boolean(camera)} onClick={() => controlMedia("camera")}>{camera ? <Camera size={18} /> : <CameraOff size={18} />}<span>Camera</span></button>
              <button type="button" aria-pressed={captions} onClick={() => setCaptions(!captions)}><Captions size={18} /><span>Captions</span></button>
              <button type="button" aria-expanded={transcriptOpen} aria-controls="transcript-panel" onClick={() => setTranscriptOpen(!transcriptOpen)}><FileText size={18} /><span>Transcript</span></button>
              <button type="button" disabled={state !== "LISTENING" && state !== "PAUSED"} onClick={session.togglePause}>
                {state === "PAUSED" ? <Play size={17} /> : <Pause size={17} />}<span>{state === "PAUSED" ? "Resume" : "Pause"}</span>
              </button>
              <button type="button" className="dock-end" onClick={() => setDialog("end")}><CircleStop size={18} /><span>End</span></button>
            </nav>
          </div>
          <div className="room-side">
            <button className="button button--outline" aria-expanded={transcriptOpen} aria-controls="transcript-panel" onClick={() => setTranscriptOpen(!transcriptOpen)}><Keyboard size={17} /> Type answer</button>
            {captions && candidate && !transcriptOpen && <div className="candidate-caption" aria-live="polite"><span>Your last answer</span><p>{candidate.content}</p></div>}
          </div>
          {transcriptOpen && <aside className="transcript-panel" id="transcript-panel" aria-labelledby="transcript-title">
            <header><h2 id="transcript-title">Transcript</h2><button className="icon-only" onClick={() => setTranscriptOpen(false)} aria-label="Close transcript"><X size={20} /></button></header>
            <div className="transcript-scroll" ref={transcriptScroll} tabIndex={0}>
              {transcript.length ? transcript.map((item, i) => <div key={i}><span>{item.role === "assistant" ? "Maya · AI interviewer" : "You"}</span><p>{item.content}</p></div>) : <p>Your conversation will appear here.</p>}
            </div>
            <form onSubmit={answerWithText}>
              <label htmlFor="typed-answer">Type an answer</label>
              <div><textarea id="typed-answer" value={answer} onChange={(event) => { setAnswer(event.target.value); if (recording) session.holdListening(); }} autoFocus
                rows={3} maxLength={6000} placeholder="Write your response…" />
              <button className="icon-only" type="submit" aria-label="Send typed answer" disabled={state !== "LISTENING" || !answer.trim()}><Send size={19} /></button></div>
            </form>
          </aside>}
        </>}

        {completing && <section className="completion-panel" role="status">
          <p className="eyebrow"><span /> Interview complete</p>
          <h1>{state === "COMPLETED" ? "Thank you for your time." : "Preparing your assessment."}</h1>
          <p>{state === "COMPLETED" ? (session.endedWithoutReport ? "The session ended before an answer was submitted." : "Your advisory assessment is ready.") : "Your assessment is based on the conversation and is subject to human review."}</p>
          {state !== "COMPLETED" && <LoaderCircle className="spinner" size={23} aria-hidden="true" />}
          {state === "COMPLETED" && (session.endedWithoutReport ? <button className="button button--primary" onClick={restart}>Return to reception <ArrowRight size={16} /></button> : <Link className="button button--primary" href="/report">Open assessment <ArrowRight size={16} /></Link>)}
        </section>}
      </section>

      <footer className="candidate-footer">
        <span><LockKeyhole size={13} /> Private candidate session</span>
        {!seatEntered && <span className="footer-instruction">Camera optional <i /> Typed answers available</span>}
        <button className="button button--quiet" onClick={() => setDialog("settings")}><Settings2 size={16} /> Scene settings</button>
        {unavailable && <span className="voice-guide-note" role="status">Device voice unavailable</span>}
      </footer>

      {dialog && <InterviewDialog onClose={() => setDialog(null)} title={dialog === "end" ? "End your interview?" : dialog === "media" ? "Allow media access?" : "Scene settings"}>
        {dialog === "end" ? <>
          <p>{candidate ? "This ends the session and generates an advisory assessment from the answers you submitted." : "No answer has been submitted. Ending now closes the session without an assessment."}</p>
          <div className="dialog-actions"><button className="button button--outline" onClick={() => setDialog(null)}>Keep interviewing</button><button className="button button--danger" onClick={() => { setDialog(null); void session.finishInterview(); }}>End interview</button></div>
        </> : dialog === "media" ? <>
          <p>Allow AI HR to request access when you turn on the camera or record an answer. Video stays on this device. Recorded answers are sent for transcription.</p>
          <div className="dialog-actions"><button className="button button--outline" onClick={() => setDialog(null)}>Keep media off</button><button className="button button--primary" onClick={() => { updateMedia(true); setDialog(null); }}>Allow requests</button></div>
        </> : <>
          <label className="setting-select">Scene detail<select value={mode} onChange={(event) => setMode(event.target.value as SceneMode)}><option value="auto">Adaptive 3D</option><option value="low">Lightweight 3D</option><option value="still">Still studio</option></select></label>
          <label className="setting-check"><input type="checkbox" checked={guideEnabled} onChange={(event) => { setGuideEnabled(event.target.checked); if (!event.target.checked) stopGuide(); }} /> Spoken setup and status guidance</label>
          <label className="setting-check"><input type="checkbox" checked={motionEnabled} disabled={systemReduced || mode === "still"} onChange={(event) => setMotion(event.target.checked)} /> Scene animation</label>
          {(seatEntered || preparing) && <label className="setting-check"><input type="checkbox" checked={media} disabled={!privacy || completing} onChange={(event) => updateMedia(event.target.checked)} /> Allow media requests</label>}
          <a className="studio-credit" href="/scenes/studio/ATTRIBUTION.txt" target="_blank" rel="noreferrer">3D model credits <ArrowUpRight size={13} /></a>
        </>}
      </InterviewDialog>}
    </main>
  );
}
