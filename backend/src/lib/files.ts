import { HttpError } from "./http.js";

export const MODEL_EXTS = ["stl", "3mf", "obj", "glb", "gltf", "step", "stp"] as const;
export const ATTACHMENT_EXTS = ["jpg", "jpeg", "png", "webp", "pdf", ...MODEL_EXTS] as const;

export const extOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

export function mimeFor(ext: string): string {
  switch (ext) {
    case "glb": return "model/gltf-binary";
    case "gltf": return "model/gltf+json";
    case "stl": return "model/stl";
    case "jpg": case "jpeg": return "image/jpeg";
    case "png": return "image/png";
    case "webp": return "image/webp";
    case "pdf": return "application/pdf";
    default: return "application/octet-stream";
  }
}

const head = (buf: Buffer, n = 256) => buf.subarray(0, n).toString("latin1");

/** Checks that the file contents match the claimed extension. This is not a malware scan. */
export function validateContent(ext: string, buf: Buffer): void {
  const bad = (m: string) => new HttpError(400, m, "file");
  if (buf.length === 0) throw bad("The file is empty.");
  switch (ext) {
    case "stl": {
      const binary = buf.length >= 84 && 84 + 50 * buf.readUInt32LE(80) === buf.length;
      if (!binary && !head(buf, 5).toLowerCase().startsWith("solid")) throw bad("This does not look like a valid STL file.");
      break;
    }
    case "3mf": if (buf.readUInt32BE(0) !== 0x504b0304) throw bad("This does not look like a valid 3MF file."); break;
    case "glb": if (head(buf, 4) !== "glTF") throw bad("This does not look like a valid GLB file."); break;
    case "gltf": if (!buf.toString("utf8", 0, 64).trimStart().startsWith("{")) throw bad("This does not look like a valid glTF file."); break;
    case "obj": {
      if (buf.subarray(0, 4096).includes(0)) throw bad("This does not look like a valid OBJ file.");
      if (!/^v\s/m.test(buf.toString("utf8", 0, Math.min(buf.length, 200000)))) throw bad("This OBJ file has no vertices.");
      break;
    }
    case "step": case "stp": if (!head(buf, 200).includes("ISO-10303-21")) throw bad("This does not look like a valid STEP file."); break;
    case "jpg": case "jpeg": if (buf[0] !== 0xff || buf[1] !== 0xd8) throw bad("This is not a valid JPEG image."); break;
    case "png": if (buf.readUInt32BE(0) !== 0x89504e47) throw bad("This is not a valid PNG image."); break;
    case "webp": if (head(buf, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") throw bad("This is not a valid WebP image."); break;
    case "pdf": if (!head(buf, 5).startsWith("%PDF")) throw bad("This is not a valid PDF."); break;
    default: throw bad("This file type is not supported.");
  }
}
