"use client";

/* three.js objects are updated imperatively every frame, which this rule is not written for */
/* eslint-disable react-hooks/immutability */

import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";

const HEIGHT = 60;          // mm
const LAYER = 0.2;          // mm, shown in the label
const LAYERS = Math.round(HEIGHT / LAYER);
const WALL = 2;

/** Outer radius of the vase at height fraction t (0 to 1). */
const radius = (t: number) => 11 + 13 * Math.pow(Math.sin(Math.PI * t * 0.9), 1.3) - 5 * Math.exp(-((t - 0.78) ** 2) / 0.012) + 5 * Math.exp(-((t - 1) ** 2) / 0.004);

/** Phones and low-core machines get a lighter model and a lower pixel ratio. */
const isLight = () => typeof window !== "undefined" && (window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4 || window.innerWidth < 700);

function buildGeometry(light: boolean) {
  const n = light ? 90 : 160;
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, 0)];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector2(radius(t), t * HEIGHT)); }
  for (let i = n; i >= 0; i--) { const t = i / n; pts.push(new THREE.Vector2(radius(t) - WALL, t * HEIGHT)); }
  pts.push(new THREE.Vector2(0.001, WALL));
  return new THREE.LatheGeometry(pts, light ? 72 : 128);
}

/** A striped bump map so the surface shows printed layer lines. */
function layerTexture() {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 32;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, "#fff"); grad.addColorStop(0.55, "#777"); grad.addColorStop(1, "#000");
  g.fillStyle = grad; g.fillRect(0, 0, 4, 32);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, LAYERS);
  t.anisotropy = 8;
  return t;
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

type Props = { onProgress?: (p: number) => void; still?: boolean };

function Printer({ onProgress, still }: Props) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const nozzle = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const geometry = useMemo(() => buildGeometry(isLight()), []);
  const bump = useMemo(() => layerTexture(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), HEIGHT), []);

  useFrame(({ clock }, dt) => {
    const cycle = 15, print = 10;
    const t = clock.elapsedTime % cycle;
    const p = still ? 1 : t < print ? ease(t / print) : 1;
    const printing = !still && t < print;
    const y = p * HEIGHT;
    plane.constant = y + 0.01;
    onProgress?.(p);
    if (group.current) group.current.rotation.y += dt * (printing ? 0.28 : 0.7);
    const r = radius(p) + 0.2;
    if (ring.current) { ring.current.position.y = y; ring.current.scale.set(r, r, 1); ring.current.visible = printing; }
    if (nozzle.current) {
      const a = clock.elapsedTime * 3.2;
      nozzle.current.position.set(Math.cos(a) * r, y + 3, Math.sin(a) * r);
      nozzle.current.visible = printing;
    }
    if (light.current) { light.current.position.set(0, y + 8, 0); light.current.intensity = printing ? 1800 : 0; }
  });

  return (
    <>
      <group ref={group}>
        <mesh geometry={geometry}>
          <meshStandardMaterial color="#d3d8dc" roughness={0.55} metalness={0.12} bumpMap={bump} bumpScale={0.9} side={THREE.DoubleSide} clippingPlanes={[plane]} />
        </mesh>
      </group>
      {/* glowing front of the print */}
      <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1, 0.018, 12, 128]} />
        <meshBasicMaterial color="#9cf02f" toneMapped={false} />
      </mesh>
      {/* hot end */}
      <group ref={nozzle}>
        <mesh position={[0, 3.2, 0]}><boxGeometry args={[4, 4.5, 4]} /><meshStandardMaterial color="#4a5158" roughness={0.45} metalness={0.5} /></mesh>
        <mesh rotation={[Math.PI, 0, 0]} position={[0, 0.2, 0]}><coneGeometry args={[1.1, 2.4, 20]} /><meshStandardMaterial color="#b8bec4" roughness={0.3} metalness={0.9} /></mesh>
        <mesh position={[0, -1.2, 0]}><sphereGeometry args={[0.35, 12, 12]} /><meshBasicMaterial color="#9cf02f" toneMapped={false} /></mesh>
      </group>
      <pointLight ref={light} color="#8be31f" distance={70} decay={2} />
      {/* build plate */}
      <mesh position={[0, -1.1, 0]}><cylinderGeometry args={[46, 47, 2.2, 96]} /><meshStandardMaterial color="#101315" roughness={0.7} metalness={0.2} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}><ringGeometry args={[43.5, 44.2, 96]} /><meshBasicMaterial color="#8be31f" transparent opacity={0.55} toneMapped={false} /></mesh>
      <gridHelper args={[88, 22, "#2c3339", "#1c2126"]} position={[0, 0.03, 0]} />
    </>
  );
}

export default function HeroScene({ onProgress, still }: Props) {
  const [dpr, setDpr] = useState(() => (isLight() ? 1 : 1.5));
  return (
    <Canvas dpr={dpr} camera={{ fov: 32, position: [92, 60, 116], near: 1, far: 600 }} gl={{ antialias: true, localClippingEnabled: true }}>
      <hemisphereLight args={["#f2f5f7", "#1c1f22", 0.9]} />
      <directionalLight position={[60, 90, 40]} intensity={2.6} />
      <directionalLight position={[-60, 30, -50]} intensity={0.7} color="#c9d2d8" />
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Printer onProgress={onProgress} still={still} />
      <OrbitControls target={[0, 28, 0]} enableZoom={false} enablePan={false} minPolarAngle={0.7} maxPolarAngle={1.52} rotateSpeed={0.6} />
    </Canvas>
  );
}
