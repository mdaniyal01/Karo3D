import * as THREE from "three";
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from "three-bvh-csg";

export type Kind = "cube" | "sphere" | "cylinder" | "cone" | "torus" | "mesh";
export type Vec3 = [number, number, number];
/** Scene units are millimetres. For primitives, size in mm = base size × scale. */
export type EObj = {
  id: string; name: string; kind: Kind; position: Vec3; rotation: Vec3 /* degrees */; scale: Vec3; color: string;
  geometry?: THREE.BufferGeometry; // only for kind "mesh" (baked boolean results)
};
export type CsgOp = "union" | "subtract" | "intersect";

const cache = new Map<Kind, THREE.BufferGeometry>();

function build(kind: Kind): THREE.BufferGeometry {
  switch (kind) {
    case "cube": return new THREE.BoxGeometry(1, 1, 1);
    case "sphere": return new THREE.SphereGeometry(0.5, 48, 32);
    case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 48);
    case "torus": return new THREE.TorusGeometry(0.35, 0.15, 24, 64).rotateX(Math.PI / 2);
    default: throw new Error("No built-in geometry for " + kind);
  }
}

export function geometryFor(o: EObj): THREE.BufferGeometry {
  if (o.kind === "mesh") {
    if (!o.geometry) throw new Error("Mesh object without geometry");
    return o.geometry;
  }
  let g = cache.get(o.kind);
  if (!g) { g = build(o.kind); cache.set(o.kind, g); }
  return g;
}

export function baseSize(o: EObj): Vec3 {
  const g = geometryFor(o);
  if (!g.boundingBox) g.computeBoundingBox();
  const s = new THREE.Vector3();
  g.boundingBox!.getSize(s);
  return [Math.max(s.x, 1e-6), Math.max(s.y, 1e-6), Math.max(s.z, 1e-6)];
}

export const sizeOf = (o: EObj): Vec3 => { const b = baseSize(o); return [b[0] * o.scale[0], b[1] * o.scale[1], b[2] * o.scale[2]]; };

export function matrixOf(o: EObj): THREE.Matrix4 {
  const d = Math.PI / 180;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...o.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rotation[0] * d, o.rotation[1] * d, o.rotation[2] * d)),
    new THREE.Vector3(...o.scale),
  );
}

/** Non-indexed geometry in world space with only position and normal attributes. */
export function worldGeometry(o: EObj): THREE.BufferGeometry {
  let g = geometryFor(o).clone();
  if (g.index) g = g.toNonIndexed();
  for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
  g.applyMatrix4(matrixOf(o));
  g.computeVertexNormals();
  return g;
}

export function combine(objs: EObj[], op: CsgOp): THREE.BufferGeometry {
  if (objs.length < 2) throw new Error("Select at least two objects.");
  const ev = new Evaluator();
  ev.useGroups = false;
  ev.attributes = ["position", "normal"];
  const operation = op === "union" ? ADDITION : op === "subtract" ? SUBTRACTION : INTERSECTION;
  let acc = new Brush(worldGeometry(objs[0]!));
  acc.updateMatrixWorld(true);
  for (const o of objs.slice(1)) {
    const next = new Brush(worldGeometry(o));
    next.updateMatrixWorld(true);
    acc = ev.evaluate(acc, next, operation);
    acc.updateMatrixWorld(true);
  }
  const out = acc.geometry;
  if (!out.attributes.position || out.attributes.position.count === 0) throw new Error("The result is empty. The shapes may not overlap.");
  return out;
}

/** Moves a baked geometry so its centre is at the origin; returns the centre as the object position. */
export function centred(g: THREE.BufferGeometry): { geometry: THREE.BufferGeometry; center: Vec3 } {
  g.computeBoundingBox();
  const c = new THREE.Vector3();
  g.boundingBox!.getCenter(c);
  g.translate(-c.x, -c.y, -c.z);
  g.computeBoundingBox();
  return { geometry: g, center: [c.x, c.y, c.z] };
}

/** Binary STL (Z-up, millimetres) of everything in the scene. Editor Y-up becomes STL Z-up. */
export function exportStl(objs: EObj[]): ArrayBuffer {
  const geos = objs.map(worldGeometry);
  const tris = geos.reduce((n, g) => n + g.attributes.position!.count / 3, 0);
  const buf = new ArrayBuffer(84 + 50 * tris);
  const view = new DataView(buf);
  view.setUint32(80, tris, true);
  let off = 84;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const conv = (v: THREE.Vector3) => v.set(v.x, -v.z, v.y);
  for (const g of geos) {
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i += 3) {
      conv(a.fromBufferAttribute(p, i)); conv(b.fromBufferAttribute(p, i + 1)); conv(c.fromBufferAttribute(p, i + 2));
      n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      for (const v of [n, a, b, c]) { view.setFloat32(off, v.x, true); view.setFloat32(off + 4, v.y, true); view.setFloat32(off + 8, v.z, true); off += 12; }
      off += 2;
    }
    g.dispose();
  }
  return buf;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const base64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export type ProjectJson = { version: 1; objects: (Omit<EObj, "geometry"> & { positions?: string })[] };

export function serialize(objs: EObj[]): ProjectJson {
  return {
    version: 1,
    objects: objs.map(({ geometry, ...o }) => {
      if (o.kind !== "mesh" || !geometry) return o;
      const pos = (geometry.index ? geometry.toNonIndexed() : geometry).attributes.position!;
      return { ...o, positions: bytesToBase64(new Uint8Array(new Float32Array(pos.array).buffer)) };
    }),
  };
}

export function deserialize(p: ProjectJson): EObj[] {
  return p.objects.map(({ positions, ...o }) => {
    if (o.kind !== "mesh") return o as EObj;
    if (!positions) throw new Error("A saved mesh is missing its geometry.");
    const bytes = base64ToBytes(positions);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(bytes.buffer), 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    return { ...o, geometry: g } as EObj;
  });
}
