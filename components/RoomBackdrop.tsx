"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { RoomView } from "@/components/InterviewRoom3D";

const Room = dynamic(() => import("@/components/InterviewRoom3D").then((module) => module.InterviewRoom3D), { ssr: false });

export type SceneMode = "auto" | "low" | "still";
export type InterviewerPose = "idle" | "reviewing" | "speaking";

export function RoomBackdrop({ view, mode, motion, photo, pose }: {
  view: RoomView;
  mode: SceneMode;
  motion: boolean;
  photo: boolean;
  pose: InterviewerPose;
}) {
  const [available, setAvailable] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const work = window.setTimeout(() => {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const canvas = document.createElement("canvas");
        try {
          const context = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
          setAvailable(Boolean(context));
          context?.getExtension("WEBGL_lose_context")?.loseContext();
        } catch { setAvailable(false); }
      }
    }, 0);
    return () => window.clearTimeout(work);
  }, []);

  const onReady = useCallback(() => setReady(true), []);
  const onFailure = useCallback(() => { setFailed(true); setReady(false); }, []);
  const staticMode = mode === "still" || !motion || !available || failed;
  // Release the renderer and its lighting pass as soon as the photographic portrait takes over.
  const showRoom = !staticMode && !photo;

  return (
    <div className="room-backdrop" aria-hidden="true">
      <div className={`room-still room-still--${view}`} />
      {showRoom && <div className={`room-webgl ${ready ? "is-loaded" : ""}`} data-scene-ready={ready}>
        <Room view={view} still={!motion} quality={mode === "low" ? "low" : "auto"} onReady={onReady} onFailure={onFailure} />
      </div>}
      {photo && <div className={`photo-stage photo-stage--${pose}`}>
        <div className="photo-frame photo-idle" />
        <div className="photo-frame photo-reviewing" />
        <div className="photo-frame photo-speaking" />
      </div>}
      <div className={`scene-grade scene-grade--${photo ? "portrait" : view}`} />
    </div>
  );
}
