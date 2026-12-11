"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { RoomView } from "@/components/InterviewRoom3D";
import type { StudioPose } from "@/components/InterviewStudio3D";

const Room = dynamic(() => import("@/components/InterviewRoom3D").then((mod) => mod.InterviewRoom3D), { ssr: false });
const Studio = dynamic(() => import("@/components/InterviewStudio3D").then((mod) => mod.InterviewStudio3D), { ssr: false });

export type SceneMode = "studio" | "auto" | "low" | "still";

function LiveStage({ view, lightweight, pose, speechLevel, onFailure }: {
  view: RoomView;
  lightweight: boolean;
  pose: StudioPose;
  speechLevel: number;
  onFailure: () => void;
}) {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const studio = view === "interview";
  return (
    <div className={`room-webgl ${ready ? "is-loaded" : ""}`} data-scene-ready={ready} data-scene={studio ? "live-interviewer" : "executive-suite"}>
      {studio
        ? <Studio pose={pose} speechLevel={speechLevel} lightweight={lightweight} onReady={onReady} onFailure={onFailure} />
        : <Room view={view} still={false} quality={lightweight ? "low" : "auto"} onReady={onReady} onFailure={onFailure} />}
    </div>
  );
}

export function RoomBackdrop({ view, mode, motion, pose, speechLevel }: {
  view: RoomView;
  mode: SceneMode;
  motion: boolean;
  pose: StudioPose;
  speechLevel: number;
}) {
  const [available, setAvailable] = useState(false);
  const [failed, setFailed] = useState(false);
  const [compact, setCompact] = useState(false);
  const wants3D = (mode === "auto" || mode === "low") && motion;

  useEffect(() => {
    if (!wants3D) return;
    const media = matchMedia("(max-width: 820px), (pointer: coarse)");
    const info = () => setCompact(media.matches);
    info();
    media.addEventListener("change", info);
    const work = window.setTimeout(() => {
      const canvas = document.createElement("canvas");
      try {
        const context = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
        setAvailable(Boolean(context));
        context?.getExtension("WEBGL_lose_context")?.loseContext();
      } catch { setAvailable(false); }
    }, 0);
    return () => {
      media.removeEventListener("change", info);
      window.clearTimeout(work);
    };
  }, [wants3D]);

  const onFailure = useCallback(() => setFailed(true), []);
  const studio = view === "interview";
  const live = wants3D && available && !failed;

  // A lost WebGL context (GPU reset, memory pressure, backgrounded tab) must never leave an empty or frozen
  // scene. Listening in the capture phase catches the event even if the scene's own listener is not attached yet.
  useEffect(() => {
    if (!live) return;
    const lost = (event: Event) => {
      event.preventDefault();
      setFailed(true);
    };
    document.addEventListener("webglcontextlost", lost, true);
    return () => document.removeEventListener("webglcontextlost", lost, true);
  }, [live]);

  return (
    <div className="room-backdrop" aria-hidden="true">
      <div className="room-still room-still--portrait" />
      {studio && motion && <div className={`room-still room-still--speaking ${pose === "speaking" ? "is-visible" : ""}`} />}
      {live && <LiveStage key={studio ? "studio" : "suite"} view={view}
        lightweight={mode === "low" || studio && compact} pose={pose} speechLevel={speechLevel} onFailure={onFailure} />}
      <div className={`scene-grade scene-grade--${view}`} />
    </div>
  );
}
