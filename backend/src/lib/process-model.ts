import { HttpError } from "./http.js";
import {
  analyzeGlb, analyzeGltfJson, analyzeTriangles, noAnalysis, parseObj, parseStl, trianglesToGlb, type Analysis,
} from "./mesh.js";

export type Processed = { analysis: Analysis; preview: { buf: Buffer; format: "glb" | "gltf" } | null };

/** Reads a model file, measures it, checks the mesh, and builds a web preview where the format allows. */
export function processModelFile(ext: string, buf: Buffer): Processed {
  try {
    if (ext === "stl" || ext === "obj") {
      const pos = ext === "stl" ? parseStl(buf) : parseObj(buf);
      return { analysis: analyzeTriangles(pos), preview: { buf: trianglesToGlb(pos), format: "glb" } };
    }
    if (ext === "glb") return { analysis: analyzeGlb(buf), preview: { buf, format: "glb" } };
    if (ext === "gltf") return { analysis: analyzeGltfJson(JSON.parse(buf.toString("utf8"))), preview: { buf, format: "gltf" } };
    return { analysis: noAnalysis(), preview: null };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, "This file could not be read. It may be damaged.", "file");
  }
}
