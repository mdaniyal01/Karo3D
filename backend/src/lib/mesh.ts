import { HttpError } from "./http.js";

export type Analysis = {
  dimensionsMm: { x: number; y: number; z: number } | null;
  triangles: number | null;
  closedMesh: boolean | null;
  openEdges: number | null;
  unit: string;
  warnings: string[];
};

const MAX_TRIANGLES = 1_500_000;

/** Returns 9 floats per triangle. */
export function parseStl(buf: Buffer): Float32Array {
  const isBinary = buf.length >= 84 && 84 + 50 * buf.readUInt32LE(80) === buf.length;
  if (isBinary) {
    const n = buf.readUInt32LE(80);
    if (n > MAX_TRIANGLES) throw new HttpError(400, "This model has too many triangles (limit 1.5 million).", "file");
    const out = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k++) out[i * 9 + k] = buf.readFloatLE(o + k * 4);
    }
    return out;
  }
  const text = buf.toString("utf8");
  const nums: number[] = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) nums.push(Number(m[1]), Number(m[2]), Number(m[3]));
  if (nums.length === 0 || nums.length % 9 !== 0) throw new HttpError(400, "Could not read triangles from this STL file.", "file");
  if (nums.length / 9 > MAX_TRIANGLES) throw new HttpError(400, "This model has too many triangles (limit 1.5 million).", "file");
  return Float32Array.from(nums);
}

export function parseObj(buf: Buffer): Float32Array {
  const verts: number[] = [];
  const out: number[] = [];
  for (const line of buf.toString("utf8").split(/\r?\n/)) {
    if (line.startsWith("v ")) {
      const p = line.trim().split(/\s+/);
      verts.push(Number(p[1]), Number(p[2]), Number(p[3]));
    } else if (line.startsWith("f ")) {
      const idx = line.trim().split(/\s+/).slice(1).map((t) => {
        const raw = parseInt(t.split("/")[0] ?? "", 10);
        return raw < 0 ? verts.length / 3 + raw : raw - 1;
      });
      for (let i = 1; i + 1 < idx.length; i++) {
        for (const vi of [idx[0]!, idx[i]!, idx[i + 1]!]) {
          const v = vi * 3;
          if (!(v >= 0 && v + 2 < verts.length)) throw new HttpError(400, "This OBJ file has invalid face indices.", "file");
          out.push(verts[v]!, verts[v + 1]!, verts[v + 2]!);
        }
      }
    }
  }
  if (out.length === 0) throw new HttpError(400, "This OBJ file has no faces.", "file");
  if (out.length / 9 > MAX_TRIANGLES) throw new HttpError(400, "This model has too many triangles (limit 1.5 million).", "file");
  return Float32Array.from(out);
}

export function boundsOf(pos: Float32Array) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = pos[i + k]!;
      if (v < min[k]!) min[k] = v;
      if (v > max[k]!) max[k] = v;
    }
  }
  return { min, max };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** A closed (watertight) mesh has every edge shared by exactly two triangles. */
export function edgeCheck(pos: Float32Array): { closed: boolean; openEdges: number } {
  const ids = new Map<string, number>();
  const idOf = (i: number) => {
    const key = `${Math.round(pos[i]! * 1e4)},${Math.round(pos[i + 1]! * 1e4)},${Math.round(pos[i + 2]! * 1e4)}`;
    let id = ids.get(key);
    if (id === undefined) { id = ids.size; ids.set(key, id); }
    return id;
  };
  const edges = new Map<number, number>();
  const add = (a: number, b: number) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const k = lo * 4_000_000 + hi;
    edges.set(k, (edges.get(k) ?? 0) + 1);
  };
  for (let t = 0; t < pos.length; t += 9) {
    const a = idOf(t), b = idOf(t + 3), c = idOf(t + 6);
    add(a, b); add(b, c); add(c, a);
  }
  let open = 0;
  for (const n of edges.values()) if (n !== 2) open++;
  return { closed: open === 0, openEdges: open };
}

export function analyzeTriangles(pos: Float32Array): Analysis {
  const { min, max } = boundsOf(pos);
  const { closed, openEdges } = edgeCheck(pos);
  const warnings: string[] = ["Units assumed to be millimetres."];
  if (!closed) warnings.push(`The mesh is not watertight (${openEdges} open or shared edges). It may need repair before printing.`);
  return {
    dimensionsMm: { x: round(max[0]! - min[0]!), y: round(max[1]! - min[1]!), z: round(max[2]! - min[2]!) },
    triangles: pos.length / 9, closedMesh: closed, openEdges, unit: "mm", warnings,
  };
}

/** Bounds from glTF accessor min/max. Approximate: ignores node transforms. glTF units are metres, converted to mm. */
export function analyzeGltfJson(json: any): Analysis {
  const warnings = ["Size is approximate (read from the file's accessors) and assumes metres converted to millimetres.", "Printability was not checked for this format."];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const mesh of json?.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const acc = json.accessors?.[prim.attributes?.POSITION];
      if (acc?.min && acc?.max) {
        for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k]!, acc.min[k]); max[k] = Math.max(max[k]!, acc.max[k]); }
      }
      const count = prim.indices !== undefined ? json.accessors?.[prim.indices]?.count : acc?.count;
      if (typeof count === "number") triangles += Math.floor(count / 3);
    }
  }
  const ok = min.every(Number.isFinite);
  return {
    dimensionsMm: ok ? { x: round((max[0]! - min[0]!) * 1000), y: round((max[1]! - min[1]!) * 1000), z: round((max[2]! - min[2]!) * 1000) } : null,
    triangles: triangles || null, closedMesh: null, openEdges: null, unit: "mm", warnings,
  };
}

export function analyzeGlb(buf: Buffer): Analysis {
  const jsonLen = buf.readUInt32LE(12);
  if (buf.toString("latin1", 16, 20) !== "JSON" || 20 + jsonLen > buf.length) throw new HttpError(400, "This GLB file is damaged.", "file");
  return analyzeGltfJson(JSON.parse(buf.toString("utf8", 20, 20 + jsonLen)));
}

export const noAnalysis = (): Analysis => ({
  dimensionsMm: null, triangles: null, closedMesh: null, openEdges: null, unit: "mm",
  warnings: ["Preview and size check are not available for this format yet. The file is stored safely and our team can review it."],
});

/** Builds a GLB (flat shaded, Y-up) from Z-up triangle data so the web viewer shows STL/OBJ models upright. */
export function trianglesToGlb(pos: Float32Array): Buffer {
  const n = pos.length / 3;
  const p = new Float32Array(pos.length);
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < n; i++) {
    p[i * 3] = pos[i * 3]!; p[i * 3 + 1] = pos[i * 3 + 2]!; p[i * 3 + 2] = -pos[i * 3 + 1]!;
  }
  for (let t = 0; t < n; t += 3) {
    const o = t * 3;
    const ux = p[o + 3]! - p[o]!, uy = p[o + 4]! - p[o + 1]!, uz = p[o + 5]! - p[o + 2]!;
    const vx = p[o + 6]! - p[o]!, vy = p[o + 7]! - p[o + 1]!, vz = p[o + 8]! - p[o + 2]!;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (let k = 0; k < 3; k++) { nor[o + k * 3] = nx; nor[o + k * 3 + 1] = ny; nor[o + k * 3 + 2] = nz; }
  }
  const { min, max } = boundsOf(p);
  const bin = Buffer.concat([Buffer.from(p.buffer), Buffer.from(nor.buffer)]);
  const json = {
    asset: { version: "2.0", generator: "karo3d" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.78, 0.8, 0.82, 1], metallicFactor: 0.1, roughnessFactor: 0.65 } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: p.byteLength, target: 34962 },
      { buffer: 0, byteOffset: p.byteLength, byteLength: nor.byteLength, target: 34962 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: n, type: "VEC3", min, max },
      { bufferView: 1, componentType: 5126, count: n, type: "VEC3" },
    ],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const binBuf = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  const ch = (len: number, type: number) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([head, ch(jsonBuf.length, 0x4e4f534a), jsonBuf, ch(binBuf.length, 0x004e4942), binBuf]);
}
