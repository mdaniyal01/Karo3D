"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api";

type State<T> = { key: string; data?: T; error?: ApiError };

/** Loads data from the API. Pass null to skip. `loading` is true until the current path has answered. */
export function useApi<T>(path: string | null) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<State<T> | null>(null);
  const key = `${path}#${nonce}`;

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api<T>(path)
      .then((data) => { if (!cancelled) setState({ key, data }); })
      .catch((e) => { if (!cancelled) setState({ key, error: e instanceof ApiError ? e : new ApiError("Something went wrong.", 0) }); });
    return () => { cancelled = true; };
  }, [path, key]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const settled = state && (state.key === key || (state.key.startsWith(`${path}#`) && state.data !== undefined));
  return {
    data: settled ? state.data : undefined,
    error: settled && state.key === key ? state.error : undefined,
    loading: path !== null && !(state && state.key === key),
    reload,
  };
}
