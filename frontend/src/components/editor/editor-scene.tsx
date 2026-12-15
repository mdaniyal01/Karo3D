"use client";

import { Edges, OrbitControls, OrthographicCamera, PerspectiveCamera, TransformControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useRef } from "react";
import type * as THREE from "three";
import { geometryFor, type EObj, type Vec3 } from "./geometry";

export type GizmoMode = "translate" | "rotate" | "scale";
type Props = {
  objects: EObj[]; selectedIds: string[]; mode: GizmoMode; ortho: boolean;
  snap: { on: boolean; move: number; rotate: number; scale: number };
  onSelect: (id: string | null, additive: boolean) => void;
  onTransformEnd: (id: string, t: { position: Vec3; rotation: Vec3; scale: Vec3 }) => void;
};

const toDeg = (r: number) => Math.round(((r * 180) / Math.PI) * 100) / 100;
const rad = (d: Vec3): Vec3 => [(d[0] * Math.PI) / 180, (d[1] * Math.PI) / 180, (d[2] * Math.PI) / 180];

export default function EditorScene({ objects, selectedIds, mode, ortho, snap, onSelect, onTransformEnd }: Props) {
  const selRef = useRef<THREE.Mesh>(null);
  const primaryId = selectedIds.length === 1 ? selectedIds[0] : null;

  function commit() {
    const m = selRef.current;
    if (!primaryId || !m) return;
    onTransformEnd(primaryId, {
      position: [m.position.x, m.position.y, m.position.z],
      rotation: [toDeg(m.rotation.x), toDeg(m.rotation.y), toDeg(m.rotation.z)],
      scale: [m.scale.x, m.scale.y, m.scale.z],
    });
  }

  return (
    <Canvas dpr={[1, 1.75]} onPointerMissed={() => onSelect(null, false)} gl={{ antialias: true }}>
      {ortho
        ? <OrthographicCamera key="o" makeDefault position={[120, 100, 160]} zoom={3.4} near={-3000} far={5000} />
        : <PerspectiveCamera key="p" makeDefault position={[120, 100, 160]} fov={40} near={1} far={5000} />}
      <hemisphereLight args={["#ffffff", "#3a3f44", 1.0]} />
      <directionalLight position={[200, 300, 150]} intensity={2.2} />
      <directionalLight position={[-200, 100, -150]} intensity={0.8} />
      <gridHelper args={[400, 40, "#4a5157", "#2a2e32"]} />
      {objects.map((o) => {
        const selected = selectedIds.includes(o.id);
        return (
          <mesh key={o.id} ref={o.id === primaryId ? selRef : undefined} geometry={geometryFor(o)} position={o.position} rotation={rad(o.rotation)} scale={o.scale}
            onClick={(e) => { e.stopPropagation(); onSelect(o.id, e.shiftKey || e.ctrlKey || e.metaKey); }}>
            <meshStandardMaterial color={o.color} roughness={0.55} metalness={0.1} />
            {selected && <Edges threshold={20} color="#8be31f" />}
          </mesh>
        );
      })}
      {primaryId && (
        <TransformControls key={`${primaryId}-${mode}`} object={selRef as React.RefObject<THREE.Object3D>} mode={mode} size={0.8}
          translationSnap={snap.on ? snap.move : null} rotationSnap={snap.on ? (snap.rotate * Math.PI) / 180 : null} scaleSnap={snap.on ? snap.scale : null}
          onMouseUp={commit} />
      )}
      <OrbitControls makeDefault target={[0, 20, 0]} enableDamping={false} />
    </Canvas>
  );
}
