import { ApiError, api } from "./api";

type Purpose = "model" | "request" | "editor";

export const extOfName = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");

/**
 * Sends a file straight to the storage bucket using a short-lived signed link from the API.
 * Returns the temporary key, which the matching API route then turns into a model, attachment or design.
 */
export async function directUpload(file: Blob, purpose: Purpose, ext: string, contentType = file.type || "application/octet-stream"): Promise<string> {
  const { key, url } = await api<{ key: string; url: string }>("/uploads/url", { method: "POST", body: { purpose, size: file.size, ext, contentType } });
  let res: Response;
  try {
    res = await fetch(url, { method: "PUT", headers: { "Content-Type": contentType }, body: file });
  } catch {
    throw new ApiError("The upload could not reach file storage. Check your connection and try again.", 0);
  }
  if (!res.ok) throw new ApiError("File storage rejected the upload. Try again.", res.status);
  return key;
}
