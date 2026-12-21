"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { API_BASE } from "@/lib/api";

type Props = { src: string; interactive?: boolean; autoRotate?: boolean; className?: string; toolbar?: boolean };
type Loaded = { src: string; scene?: THREE.Group; error?: string };

function disposeScene(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
}

/** Centres the model at the origin and places the camera so the whole model fits with a margin. */
function Fit({ scene, resetKey }: { scene: THREE.Group; resetKey: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as { update?: () => void } | null;
  /* three.js cameras are meant to be mutated imperatively */
  /* eslint-disable react-hooks/immutability */
  useLayoutEffect(() => {
    scene.position.set(0, 0, 0);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    scene.position.sub(box.getCenter(new THREE.Vector3()));
    const r = box.getSize(new THREE.Vector3()).length() / 2 || 1;
    const dist = (r / Math.sin((camera.fov * Math.PI) / 360)) * 1.22;
    camera.position.set(0.62, 0.5, 0.78).normalize().multiplyScalar(dist);
    camera.near = r / 100;
    camera.far = r * 100;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
    controls?.update?.();
  }, [scene, camera, controls, resetKey]);
  return null;
}

/** Fetches a GLB/glTF from the API (with the session cookie) and shows it. Load this component lazily. */
const tbBtn = "flex h-8 w-8 items-center justify-center rounded-control border border-line-strong bg-bg/70 text-fg-muted backdrop-blur transition-colors hover:text-fg aria-pressed:border-accent aria-pressed:text-accent";

export default function ModelViewer({ src, interactive = true, autoRotate = false, className = "", toolbar = false }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [spin, setSpin] = useState(autoRotate);
  const [wire, setWire] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let scene: THREE.Group | undefined;
    (async () => {
      try {
        // With bucket storage the API gives a short-lived signed link (no cookies needed). Otherwise it streams the file.
        let res: Response | null = null;
        try {
          const meta = await fetch(`${API_BASE}${src}-url`, { credentials: "include" });
          if (meta.ok) {
            const { url } = (await meta.json()) as { url: string | null };
            if (url) res = await fetch(url);
          } else if (meta.status === 404) {
            throw new Error("No 3D preview is available for this model.");
          }
        } catch (e) {
          if (e instanceof Error && e.message.startsWith("No 3D")) throw e;
        }
        res ??= await fetch(`${API_BASE}${src}`, { credentials: "include" });
        if (!res.ok) throw new Error(res.status === 404 ? "No 3D preview is available for this model." : "The 3D preview could not be loaded.");
        const buf = await res.arrayBuffer();
        const gltf = await new GLTFLoader().parseAsync(buf, "");
        scene = gltf.scene;
        if (cancelled) disposeScene(scene);
        else setLoaded({ src, scene });
      } catch (e) {
        if (!cancelled) setLoaded({ src, error: e instanceof Error ? e.message : "The 3D preview could not be loaded." });
      }
    })();
    return () => { cancelled = true; if (scene) disposeScene(scene); };
  }, [src]);

  const current = loaded?.src === src ? loaded : null;

  useEffect(() => {
    current?.scene?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) (mat as THREE.MeshStandardMaterial).wireframe = wire;
    });
  }, [wire, current?.scene]);

  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void box.current?.requestFullscreen?.();
  }

  return (
    <div ref={box} className={`relative h-full w-full overflow-hidden bg-surface-1 ${className}`}>
      {!current && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-fg-subtle" role="status">Loading 3D preview…</div>
      )}
      {current?.error && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-fg-muted" role="alert">{current.error}</div>
      )}
      {current?.scene && (
        <Canvas dpr={[1, 1.75]} camera={{ fov: 40, position: [2.5, 2, 3.5], near: 0.01, far: 100000 }} gl={{ antialias: true }}>
          <hemisphereLight args={["#ffffff", "#404448", 1.1]} />
          <directionalLight position={[6, 9, 5]} intensity={2.4} />
          <directionalLight position={[-6, 3, -5]} intensity={0.9} />
          <primitive object={current.scene} />
          <Fit scene={current.scene} resetKey={resetKey} />
          <OrbitControls makeDefault enabled={interactive} enableZoom={interactive} enablePan={false} autoRotate={spin} autoRotateSpeed={1.4} />
        </Canvas>
      )}
      {toolbar && current?.scene && (
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button type="button" className={tbBtn} aria-pressed={spin} aria-label="Auto rotate" title="Auto rotate" onClick={() => setSpin((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M13 8a5 5 0 1 1-1.5-3.5" /><path d="M13 2.5v3h-3" /></svg>
          </button>
          <button type="button" className={tbBtn} aria-pressed={wire} aria-label="Wireframe" title="Wireframe" onClick={() => setWire((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden><path d="M8 1.5 14 5v6l-6 3.5L2 11V5l6-3.5ZM2 5l6 3.5L14 5M8 8.5v6" /></svg>
          </button>
          <button type="button" className={tbBtn} aria-label="Reset view" title="Reset view" onClick={() => setResetKey((k) => k + 1)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden><circle cx="8" cy="8" r="2" /><path d="M8 1.5v2.5M8 12v2.5M1.5 8H4M12 8h2.5" /></svg>
          </button>
          <button type="button" className={tbBtn} aria-label="Fullscreen" title="Fullscreen" onClick={fullscreen}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}
