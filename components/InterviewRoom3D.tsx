"use client";

import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Mesh, Object3D, Vector3 } from "three";
import { RoomFocus } from "./RoomFocus";

export type RoomView = "reception" | "preparation" | "interview";

const suite = "/scenes/executive-suite.glb";
const decoder = "/scenes/draco/";
const poses = {
  reception: { eye: [-1.74, 1.61, 8.65], target: [1.29, 1.34, 2.68] },
  preparation: { eye: [-.58, 1.61, 5.13], target: [.36, 1.38, 2.44] },
  interview: { eye: [0, 1.25, .23], target: [0, 1.15, -3.25] },
} satisfies Record<RoomView, { eye: [number, number, number]; target: [number, number, number] }>;

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

type SuiteProps = {
  view: RoomView;
  still: boolean;
  onReady: () => void;
  onFailure: () => void;
};

function Suite({ view, still, onReady, onFailure }: SuiteProps) {
  const { scene } = useGLTF(suite, decoder, false);
  const { gl, camera, invalidate } = useThree();
  const pointer = useRef({ x: 0, y: 0 });
  const room = useMemo(() => {
    const model = scene.clone();
    model.traverse((node) => {
      if (node instanceof Mesh) {
        node.castShadow = !/sky|facade|distant|fixture|slab/i.test(node.name);
        node.receiveShadow = true;
      }
    });
    return model;
  }, [scene]);
  const model = useRef<Object3D>(null);
  const target = useRef(new Vector3(...poses[view].target));
  const eyeEnd = useMemo(() => new Vector3(...poses[view].eye), [view]);
  const targetEnd = useMemo(() => new Vector3(...poses[view].target), [view]);
  const nextPosition = useRef(new Vector3());
  const opened = view === "interview" ? 1.43 : 0;

  useLayoutEffect(() => {
    camera.position.set(...poses.reception.eye);
    camera.lookAt(...poses.reception.target);
    invalidate();
  }, [camera, invalidate]);

  useEffect(() => {
    const surface = gl.domElement;
    const lost = (event: Event) => { event.preventDefault(); onFailure(); };
    surface.addEventListener("webglcontextlost", lost);
    const ready = requestAnimationFrame(onReady);
    return () => {
      cancelAnimationFrame(ready);
      surface.removeEventListener("webglcontextlost", lost);
    };
  }, [gl, onFailure, onReady]);

  useEffect(() => {
    invalidate();
    if (still || view === "interview") return;
    const handlePointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.current = { x: event.clientX / innerWidth - .5, y: event.clientY / innerHeight - .5 };
      invalidate();
    };
    window.addEventListener("pointermove", handlePointer, { passive: true });
    return () => {
      pointer.current = { x: 0, y: 0 };
      window.removeEventListener("pointermove", handlePointer);
    };
  }, [invalidate, still, view]);

  useFrame((_, delta) => {
    const left = model.current?.getObjectByName("DoorLeft");
    const right = model.current?.getObjectByName("DoorRight");
    const position = nextPosition.current;
    const step = still ? 1 : 1 - Math.exp(-Math.min(delta, .09) * (view === "interview" ? 5.8 : 4.6));
    if (left) left.rotation.y = MathUtils.lerp(left.rotation.y, -opened, still ? 1 : Math.min(1, step * 2.5));
    if (right) right.rotation.y = MathUtils.lerp(right.rotation.y, opened, still ? 1 : Math.min(1, step * 2.5));
    position.copy(eyeEnd);
    if (!still && view !== "interview") {
      position.x += pointer.current.x * .135;
      position.y -= pointer.current.y * .06;
    }
    // Let the pivots clear the doorway before crossing its plane.
    if (view === "interview" && left && Math.abs(left.rotation.y) < 1.05) position.z = Math.max(position.z, 3.35);
    camera.position.lerp(position, step);
    target.current.lerp(targetEnd, step);
    camera.lookAt(target.current);
    if (camera.position.distanceToSquared(position) > .00001 || target.current.distanceToSquared(targetEnd) > .00001 || (left && Math.abs(left.rotation.y + opened) > .005)) invalidate();
  });

  return <primitive ref={model} object={room} dispose={null} />;
}

function FrameBudget() {
  const average = useRef(16);
  const observed = useRef(0);
  useFrame(({ viewport, setDpr }, delta) => {
    // An invalidation after idle time reports the entire idle interval.
    if (delta > .4) {
      average.current = 16;
      observed.current = 0;
      return;
    }
    if (viewport.dpr <= .8) return;
    average.current = MathUtils.lerp(average.current, Math.min(delta * 1000, 100), .12);
    observed.current += 1;
    if (observed.current > 20 && average.current > 23) {
      setDpr(Math.max(.8, viewport.dpr * .85));
      average.current = 16;
      observed.current = 0;
    }
  });
  return null;
}

function RoomCanvas({ quality, ...suiteProps }: SuiteProps & { quality: "auto" | "low" }) {
  const [display, setDisplay] = useState({ compact: true, dpr: 1 });
  useEffect(() => {
    const media = matchMedia("(max-width: 900px), (pointer: coarse)");
    const resize = () => setDisplay({
      compact: media.matches, dpr: quality === "low" ? .8 : Math.min(devicePixelRatio, media.matches ? 1 : 1.35),
    });
    resize();
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, [quality]);
  return (
    <Canvas
      dpr={display.dpr}
      frameloop="demand"
      shadows={quality === "auto" ? "soft" : false}
      camera={{ fov: 48, near: .08, far: 65 }}
      gl={{ antialias: quality === "auto", powerPreference: "low-power" }}
      fallback={null}
    >
      {quality === "auto" && <FrameBudget />}
      {quality === "auto" && !display.compact && suiteProps.view === "interview" && <RoomFocus />}
      <color attach="background" args={["#151416"]} />
      <hemisphereLight args={["#d0daed", "#685344", 1.15]} />
      <pointLight position={[2.5, 2.78, 4]} color="#ffd2a1" intensity={28} distance={8} decay={2} />
      <pointLight position={[-2.7, 2.3, 6.5]} color="#cad7ef" intensity={26} distance={10} decay={2} />
      <pointLight position={[3.7, 2.65, 2.96]} color="#ffc28e" intensity={5} distance={4} />
      <pointLight position={[.94, 1.21, -2.94]} color="#ffd4a5" intensity={1.8} distance={2} />
      <spotLight position={[-2.2, 3.05, -.4]} color="#ffd9b0" intensity={52} angle={.82} penumbra={.55}
        castShadow={quality === "auto"} shadow-bias={-.0004} shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <pointLight position={[.8, 2.4, -5.65]} color="#accdff" intensity={42} distance={9} />
      <Environment resolution={64} frames={1} environmentIntensity={.65}>
        <Lightformer form="rect" position={[0, 3, 0]} rotation-x={Math.PI / 2} scale={[8, 3, 1]} intensity={2} color="#ffe2bf" />
        <Lightformer form="rect" position={[0, 1.5, -4]} scale={[8, 3, 1]} intensity={2.8} color="#99bfe8" />
        <Lightformer form="rect" position={[-4, 1.8, 1]} rotation-y={Math.PI / 2} scale={[2, 6, 1]} intensity={.8} color="#d3ced4" />
      </Environment>
      <Suspense fallback={null}><Suite {...suiteProps} /></Suspense>
    </Canvas>
  );
}

export function InterviewRoom3D(props: SuiteProps & { quality: "auto" | "low" }) {
  return <SceneBoundary onFailure={props.onFailure}><RoomCanvas {...props} /></SceneBoundary>;
}
