"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type * as THREE from "three";
import { combine, geometryFor, matrixOf, type CsgOp, type EObj } from "@/components/editor/geometry";

const cube: EObj = { id: "c", name: "cube", kind: "cube", position: [0, 0, 0], rotation: [0, 0, 0], scale: [34, 34, 34], color: "#ccc" };
const ball: EObj = { id: "s", name: "ball", kind: "sphere", position: [13, 13, 13], rotation: [0, 0, 0], scale: [40, 40, 40], color: "#ccc" };

function Ghost({ o }: { o: EObj }) {
  const m = useMemo(() => matrixOf(o), [o]);
  const ref = useRef<THREE.Mesh>(null);
  return (
    <mesh ref={ref} geometry={geometryFor(o)} matrixAutoUpdate={false} matrix={m}>
      <meshBasicMaterial color="#8be31f" wireframe transparent opacity={0.16} />
    </mesh>
  );
}

function Content({ op }: { op: CsgOp }) {
  const group = useRef<THREE.Group>(null);
  const result = useMemo(() => combine([cube, ball], op), [op]);
  useFrame((_, dt) => { if (group.current) group.current.rotation.y += dt * 0.45; });
  return (
    <group ref={group}>
      <mesh geometry={result} key={op}>
        <meshStandardMaterial color="#d3d8dc" roughness={0.5} metalness={0.15} />
      </mesh>
      <Ghost o={cube} />
      <Ghost o={ball} />
    </group>
  );
}

/** distance: how far the camera sits (1 is the default). lift: moves the object up in the frame. */
export default function BooleanScene({ op, distance = 1, lift = 0 }: { op: CsgOp; distance?: number; lift?: number }) {
  return (
    <Canvas dpr={1.25} camera={{ fov: 34, position: [95 * distance, 70 * distance, 110 * distance], near: 1, far: 1200 }} gl={{ antialias: true }}>
      <hemisphereLight args={["#f2f5f7", "#1c1f22", 0.9]} />
      <directionalLight position={[60, 90, 40]} intensity={2.6} />
      <directionalLight position={[-60, 20, -50]} intensity={0.7} color="#c9d2d8" />
      <Content op={op} />
      <OrbitControls enableZoom={false} enablePan={false} target={[6, 6 - lift, 6]} />
    </Canvas>
  );
}
