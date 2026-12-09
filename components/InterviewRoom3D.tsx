"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, RoundedBox } from "@react-three/drei";
import { Suspense, useRef } from "react";
import * as THREE from "three";
import type { InterviewState } from "@/lib/interview-machine";

function Interviewer({ state }: { state: InterviewState }) {
  const group = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const leftArm = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (group.current) group.current.position.y = .54 + Math.sin(t * 1.5) * .012;
    if (head.current) {
      head.current.rotation.z = Math.sin(t * .55) * .018;
      head.current.rotation.x = state === "THINKING" ? -.12 + Math.sin(t) * .025 : Math.sin(t * .7) * .012;
    }
    if (mouth.current) {
      const speaking = state === "SPEAKING" || state === "GREETING";
      mouth.current.scale.y = speaking ? .018 + Math.abs(Math.sin(t * 13)) * .032 : .012;
    }
    if (leftArm.current) {
      leftArm.current.rotation.z = state === "GREETING" ? -.7 + Math.sin(t * 2.3) * .08 : -.12;
    }
  });

  return (
    <group ref={group} position={[0, .54, -.5]}>
      <RoundedBox args={[1.3, 1.65, .52]} radius={.26} smoothness={4} position={[0, -.1, -.38]}>
        <meshStandardMaterial color="#3c4643" roughness={.8} />
      </RoundedBox>
      <group position={[0, .12, .03]}>
        <mesh scale={[.82, 1.1, .52]}>
          <sphereGeometry args={[.6, 36, 24]} />
          <meshStandardMaterial color="#2f3c3e" roughness={.86} />
        </mesh>
        <mesh position={[0, .15, .47]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[.3, .82, 4]} />
          <meshStandardMaterial color="#eee9df" roughness={.9} />
        </mesh>
      </group>
      <group ref={head} position={[0, 1.1, .12]}>
        <mesh scale={[.72, .87, .72]}>
          <sphereGeometry args={[.48, 40, 32]} />
          <meshStandardMaterial color="#ad795b" roughness={.76} />
        </mesh>
        <mesh position={[0, .22, -.06]} scale={[.77, .48, .75]}>
          <sphereGeometry args={[.48, 36, 24, 0, Math.PI * 2, 0, Math.PI * .62]} />
          <meshStandardMaterial color="#44342c" roughness={.92} />
        </mesh>
        <mesh position={[-.17, .05, .34]}><sphereGeometry args={[.027, 12, 8]} /><meshStandardMaterial color="#292522" /></mesh>
        <mesh position={[.17, .05, .34]}><sphereGeometry args={[.027, 12, 8]} /><meshStandardMaterial color="#292522" /></mesh>
        <mesh ref={mouth} position={[0, -.17, .39]} scale={[.12, .025, .025]}>
          <sphereGeometry args={[1, 18, 8]} /><meshStandardMaterial color="#613b36" />
        </mesh>
      </group>
      <group ref={leftArm} position={[-.55, .2, .03]} rotation={[0, 0, -.12]}>
        <mesh position={[0, -.46, 0]} rotation={[0, 0, -.08]}>
          <capsuleGeometry args={[.15, .76, 8, 18]} /><meshStandardMaterial color="#2f3c3e" roughness={.85} />
        </mesh>
      </group>
      <group position={[.55, .2, .03]} rotation={[0, 0, .16]}>
        <mesh position={[0, -.46, 0]}><capsuleGeometry args={[.15, .76, 8, 18]} /><meshStandardMaterial color="#2f3c3e" roughness={.85} /></mesh>
      </group>
    </group>
  );
}

function Office({ state }: { state: InterviewState }) {
  return (
    <>
      <color attach="background" args={["#d8d3c9"]} />
      <fog attach="fog" args={["#d8d3c9", 8, 16]} />
      <ambientLight intensity={1.7} />
      <directionalLight position={[-4, 7, 4]} intensity={2.2} color="#fff5df" castShadow />
      <pointLight position={[4, 3, 1]} intensity={1.2} color="#dbe9dc" />
      <mesh position={[0, 1.6, -2.25]} receiveShadow><boxGeometry args={[10, 5.4, .18]} /><meshStandardMaterial color="#d9d4cb" roughness={1} /></mesh>
      <mesh position={[0, -.75, -.2]} receiveShadow rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[14, 12]} /><meshStandardMaterial color="#aaa08d" roughness={1} /></mesh>
      <group position={[-3.2, 1.4, -2]}>
        {[0, 1, 2, 3].map((i) => <RoundedBox key={i} args={[1.8, .13, .18]} radius={.025} position={[0, i * .56 - .8, .1]}><meshStandardMaterial color="#929991" /></RoundedBox>)}
        {[-.88, .88].map((x) => <RoundedBox key={x} args={[.13, 2, .18]} radius={.025} position={[x, 0, .1]}><meshStandardMaterial color="#929991" /></RoundedBox>)}
      </group>
      <group position={[3.15, 1.45, -2]}>
        <RoundedBox args={[2.12, 2.65, .14]} radius={.03}><meshStandardMaterial color="#aeb1a8" /></RoundedBox>
        <mesh position={[0, 0, .09]}><planeGeometry args={[1.82, 2.35]} /><meshStandardMaterial color="#eef2ea" emissive="#eef2ea" emissiveIntensity={.25} /></mesh>
        <mesh position={[0, 0, .17]}><boxGeometry args={[.08, 2.35, .06]} /><meshStandardMaterial color="#aeb1a8" /></mesh>
        <mesh position={[0, 0, .17]}><boxGeometry args={[1.82, .08, .06]} /><meshStandardMaterial color="#aeb1a8" /></mesh>
      </group>
      <Interviewer state={state} />
      <group position={[0, -.13, .98]}>
        <mesh castShadow receiveShadow><boxGeometry args={[7.4, .24, 2.65]} /><meshStandardMaterial color="#896044" roughness={.82} /></mesh>
        <mesh position={[0, -.5, .72]}><boxGeometry args={[7.25, .85, .18]} /><meshStandardMaterial color="#6f4a34" roughness={.88} /></mesh>
      </group>
      <group position={[-1.65, .25, .45]}>
        <RoundedBox args={[1.7, .95, .1]} radius={.05} rotation={[-.12, 0, 0]}><meshStandardMaterial color="#242d2e" metalness={.1} roughness={.58} /></RoundedBox>
        <RoundedBox args={[1.72, .09, 1.08]} radius={.04} position={[0, -.48, .37]} rotation={[.08, 0, 0]}><meshStandardMaterial color="#303a3a" roughness={.63} /></RoundedBox>
      </group>
      <ContactShadows position={[0, -.72, 0]} scale={12} blur={2.8} opacity={.4} far={4} />
    </>
  );
}

export function InterviewRoom3D({ state, fallback }: { state: InterviewState; fallback: boolean }) {
  if (fallback) return <div className="fallback-room" aria-label="Lightweight interview room"><div className="fallback-person" /><div className="fallback-desk" /></div>;
  return (
    <Canvas dpr={[1, 1.5]} shadows camera={{ position: [0, 1.45, 6.3], fov: 43 }} gl={{ antialias: true, powerPreference: "high-performance" }}>
      <Suspense fallback={null}><Office state={state} /></Suspense>
    </Canvas>
  );
}
