"use client";

import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Mesh, Object3D } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

export type StudioPose = "idle" | "reviewing" | "speaking";

type StudioProps = {
  pose: StudioPose;
  speechLevel: number;
  lightweight: boolean;
  onReady: () => void;
  onFailure: () => void;
};

const modelUrl = "/scenes/studio/live-interviewer.glb";
const setUrl = "/scenes/studio/studio-set.glb";
const decoder = "/scenes/draco/";

class StudioBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function StudioModel({ pose, speechLevel, lightweight, onReady, onFailure }: StudioProps) {
  const { scene } = useGLTF(modelUrl, false, true);
  const set = useGLTF(setUrl, decoder, false);
  const { camera, gl, invalidate } = useThree();
  const model = useMemo(() => clone(scene), [scene]);
  const room = useMemo(() => set.scene.clone(true), [set.scene]);
  const actor = useRef<Object3D>(null);
  const ready = useRef(false);

  useLayoutEffect(() => {
    camera.position.set(.055, 1.36, 1.70);
    camera.lookAt(0, 1.23, 0);
    invalidate();
  }, [camera, invalidate]);

  useEffect(() => {
    const surface = gl.domElement;
    const lost = (event: Event) => { event.preventDefault(); onFailure(); };
    surface.addEventListener("webglcontextlost", lost);
    return () => surface.removeEventListener("webglcontextlost", lost);
  }, [gl, onFailure]);

  useEffect(() => {
    invalidate();
    const timer = window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, lightweight ? 64 : 40);
    return () => window.clearInterval(timer);
  }, [invalidate, lightweight]);

  useFrame(({ clock }, delta) => {
    const group = actor.current;
    if (!group) return;
    const tilt = group.getObjectByName("head");
    const time = clock.elapsedTime;
    const step = 1 - Math.exp(-Math.min(delta, .1) * 9);
    if (tilt) {
      const nod = pose === "reviewing" ? .115 : Math.sin(time * .8) * .013;
      tilt.rotation.x = MathUtils.lerp(tilt.rotation.x, nod, step);
      tilt.rotation.y = MathUtils.lerp(tilt.rotation.y, Math.sin(time * .53) * .027, step);
      tilt.rotation.z = MathUtils.lerp(tilt.rotation.z, Math.sin(time * .65 + .3) * .012, step);
    }
    const blinkPhase = (time + 1.7) % 4.85;
    const blink = blinkPhase < .17 ? Math.sin(blinkPhase / .17 * Math.PI) : 0;
    const smile = pose === "idle" ? .16 : .06;
    const jaw = pose === "speaking" ? MathUtils.clamp(speechLevel * 1.45, 0, .78) : 0;
    group.traverse((node) => {
      if (!(node instanceof Mesh) || !node.morphTargetDictionary || !node.morphTargetInfluences) return;
      for (const [name, target] of [
        ["eyeBlinkLeft", blink], ["eyeBlinkRight", blink],
        ["mouthSmileLeft", smile], ["mouthSmileRight", smile], ["jawOpen", jaw],
      ] as const) {
        const index = node.morphTargetDictionary[name];
        if (index !== undefined) {
          node.morphTargetInfluences[index] = name.startsWith("eyeBlink")
            ? target : MathUtils.lerp(node.morphTargetInfluences[index] ?? 0, target, step);
        }
      }
    });
    if (!ready.current) {
      ready.current = true;
      requestAnimationFrame(onReady);
    }
  });

  return <>
    <primitive object={room} dispose={null} />
    <primitive ref={actor} object={model} dispose={null} />
  </>;
}

export function InterviewStudio3D(props: StudioProps) {
  return <StudioBoundary onFailure={props.onFailure}>
    <Canvas
      dpr={props.lightweight ? .82 : [1, 1.35]}
      frameloop="demand"
      camera={{ fov: 34.2, near: .05, far: 18 }}
      gl={{ antialias: !props.lightweight, powerPreference: "low-power" }}
      fallback={null}
    >
      <color attach="background" args={["#262324"]} />
      <hemisphereLight args={["#e7e5db", "#716556", 1.3]} />
      <directionalLight position={[-1.16, 2.16, 1.70]} color="#ffe3c8" intensity={1.12} />
      <pointLight position={[.60, 1.57, 1.13]} color="#e4edff" intensity={5} distance={4} />
      <pointLight position={[1.1, 1.76, -.57]} color="#ffda9e" intensity={14} distance={3.1} />
      <pointLight position={[-.65, 1.95, -.77]} color="#fff4df" intensity={11} distance={3.2} />
      <Environment resolution={64} frames={1} environmentIntensity={.44}>
        <Lightformer form="rect" position={[-1.2, 1.65, .9]} scale={[1.2, 1.6, 1]} intensity={2.2} color="#ffe9cd" />
        <Lightformer form="rect" position={[1.6, 1.75, 1.15]} scale={[1.6, 2.1, 1]} intensity={1.15} color="#cfddf5" />
      </Environment>
      <Suspense fallback={null}><StudioModel {...props} /></Suspense>
    </Canvas>
  </StudioBoundary>;
}
