"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api";

export type User = { id: string; email: string; username: string; displayName: string | null; role: "user" | "designer" | "admin" };

type AuthState = {
  /** undefined while the first check is running, null when signed out. */
  user: User | null | undefined;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const check = (retry: boolean): Promise<void> =>
      api<{ user: User | null }>("/auth/me")
        .then((r) => { if (!cancelled) setUser(r.user); })
        .catch(async () => {
          // A brief server or network hiccup must not look like being signed out.
          if (retry && !cancelled) { await new Promise((ok) => setTimeout(ok, 1500)); return check(false); }
          if (!cancelled) setUser(null);
        });
    void check(true);
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<{ user: User }>("/auth/login", { method: "POST", body: { email, password } });
    setUser(r.user);
  }, []);

  const signup = useCallback(async (email: string, username: string, password: string) => {
    const r = await api<{ user: User }>("/auth/signup", { method: "POST", body: { email, username, password } });
    setUser(r.user);
  }, []);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, login, signup, logout }), [user, login, signup, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const noopSubscribe = () => () => {};

/**
 * True once this component has hydrated. While React is hydrating, the server snapshot (false) is used, so
 * the first client render matches the server HTML even if the sign-in check finished first.
 */
function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  const hydrated = useHydrated();
  return useMemo(() => (hydrated ? ctx : { ...ctx, user: undefined }), [hydrated, ctx]);
}

/** For pages that need a signed-in user. Redirects to /login when signed out. Returns undefined while checking. */
export function useRequireUser(): User | undefined {
  const { user } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (user === null) router.replace("/login");
  }, [user, router]);
  return user ?? undefined;
}

export function useRequireAdmin(): { user: User | undefined; denied: boolean } {
  const user = useRequireUser();
  return { user, denied: !!user && user.role !== "admin" };
}
