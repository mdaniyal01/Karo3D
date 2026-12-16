"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { API_BASE } from "@/lib/api";

type Props = { src: string; interactive?: boolean; autoRotate?: boolean; className?: string };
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
function Fit({ scene }: { scene: THREE.Group }) {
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
    const dist = (r / Math.sin((camera.fov * Math.PI) / 360)) * 1.08;
    camera.position.set(0.62, 0.5, 0.78).normalize().multiplyScalar(dist);
    camera.near = r / 100;
    camera.far = r * 100;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
    controls?.update?.();
  }, [scene, camera, controls]);
  /* eslint-enable react-hooks/immutability */
  return null;
}

/** Fetches a GLB/glTF from the API (with the session cookie) and shows it. Load this component lazily. */
export default function ModelViewer({ src, interactive = true, autoRotate = false, className = "" }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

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

  return (
    <div className={`relative h-full w-full overflow-hidden bg-surface-1 ${className}`}>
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
          <Fit scene={current.scene} />
          <OrbitControls makeDefault enabled={interactive} enableZoom={interactive} enablePan={false} autoRotate={autoRotate} autoRotateSpeed={1.4} />
        </Canvas>
      )}
    </div>
  );
}
