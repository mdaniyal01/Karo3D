"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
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
    api<{ user: User | null }>("/auth/me")
      .then((r) => { if (!cancelled) setUser(r.user); })
      .catch(() => { if (!cancelled) setUser(null); });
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

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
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
