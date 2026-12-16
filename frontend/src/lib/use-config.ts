"use client";

import { useApi } from "./use-api";

/** Whether big files should be uploaded directly to storage. Undefined until the server answers. */
export function useDirectUpload(): boolean | undefined {
  const { data, error } = useApi<{ directUpload: boolean }>("/config");
  if (error) return false;
  return data?.directUpload;
}
