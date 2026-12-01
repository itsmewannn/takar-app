"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { BentoInlineLoader } from "@/components/SplashScreen";
import {
  getSupabaseBrowserClient,
  isSupabaseClientConfigured,
} from "@/lib/supabase/client";

export interface TakarAuthUser {
  id: string;
  email: string;
  name: string;
  username?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  avatarPreset?: string | null;
}

export const PROFILE_UPDATED_EVENT = "takar:profile-updated";

interface AuthContextValue {
  user: TakarAuthUser | null;
  accessToken: string | null;
  status: "loading" | "authenticated" | "unauthenticated";
  getAuthHeaders: () => Record<string, string>;
  signOut: () => Promise<void>;
  setDevFallbackSession: (devUser: TakarAuthUser) => void;
  applySupabaseSession: (session: Session) => void;
  updateUserProfileLive: (patch: Partial<Omit<TakarAuthUser, "id">>) => void;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined
);

const PUBLIC_AUTH_ROUTES = new Set(["/login", "/register"]);
const DEV_FALLBACK_SESSION_KEY = "takar_dev_auth_session_v1";
const SUPABASE_STORAGE_KEY = "takar-supabase-auth-v1";

function isSameAuthUser(
  a: TakarAuthUser | null,
  b: TakarAuthUser | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.email === b.email &&
    a.name === b.name &&
    (a.username ?? null) === (b.username ?? null) &&
    (a.bio ?? null) === (b.bio ?? null) &&
    (a.avatarUrl ?? null) === (b.avatarUrl ?? null) &&
    (a.avatarPreset ?? null) === (b.avatarPreset ?? null)
  );
}

function enrichUserWithCachedProfile(baseUser: TakarAuthUser): TakarAuthUser {
  if (typeof window === "undefined" || !baseUser.id) return baseUser;
  try {
    const raw = localStorage.getItem(`takar_profile_v2_${baseUser.id}`);
    if (!raw) return baseUser;
    const p = JSON.parse(raw) as Record<string, unknown>;
    return {
      ...baseUser,
      name:
        typeof p.display_name === "string" && p.display_name.trim()
          ? p.display_name.trim()
          : baseUser.name,
      username:
        typeof p.username === "string" && p.username.trim()
          ? p.username.trim()
          : baseUser.username ?? null,
      bio:
        typeof p.bio === "string" ? p.bio : baseUser.bio ?? null,
      avatarUrl:
        typeof p.avatar_url === "string" && p.avatar_url
          ? p.avatar_url
          : baseUser.avatarUrl ?? null,
      avatarPreset:
        typeof p.avatar_preset === "string" && p.avatar_preset
          ? p.avatar_preset
          : baseUser.avatarPreset ?? null,
    };
  } catch {
    return baseUser;
  }
}

function mapSupabaseSessionToUser(session: Session): TakarAuthUser {
  const email = session.user?.email ?? "";
  const meta = (session.user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    email.split("@")[0] ||
    "Sobat Takar";

  const base: TakarAuthUser = {
    id: session.user?.id || "takar-user",
    email,
    name: rawName,
    username:
      typeof meta.username === "string" && meta.username.trim()
        ? meta.username.trim()
        : null,
    bio: typeof meta.bio === "string" ? meta.bio : null,
    avatarUrl:
      typeof meta.avatar_url === "string" && meta.avatar_url
        ? meta.avatar_url
        : null,
    avatarPreset:
      typeof meta.avatar_preset === "string" && meta.avatar_preset
        ? meta.avatar_preset
        : null,
  };

  return enrichUserWithCachedProfile(base);
}

function readCachedSupabaseSessionFromStorage(): {
  user: TakarAuthUser;
  accessToken: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session> | null;
    if (parsed?.user?.id && parsed?.access_token) {
      return {
        user: mapSupabaseSessionToUser(parsed as Session),
        accessToken: parsed.access_token,
      };
    }
  } catch {
    // Abaikan error parse storage
  }
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";

  const [user, setUserState] = React.useState<TakarAuthUser | null>(null);
  const [accessToken, setAccessToken] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<
    "loading" | "authenticated" | "unauthenticated"
  >("loading");

  const accessTokenRef = React.useRef<string | null>(null);
  accessTokenRef.current = accessToken;

  const setUserStable = React.useCallback((next: TakarAuthUser | null) => {
    setUserState((prev) => (isSameAuthUser(prev, next) ? prev : next));
  }, []);

  const applySupabaseSession = React.useCallback(
    (session: Session) => {
      accessTokenRef.current = session.access_token ?? null;
      setUserStable(mapSupabaseSessionToUser(session));
      setAccessToken((prev) =>
        prev === (session.access_token ?? null)
          ? prev
          : (session.access_token ?? null)
      );
      setStatus("authenticated");
    },
    [setUserStable]
  );

  React.useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      try {
        const raw = localStorage.getItem(DEV_FALLBACK_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<TakarAuthUser> | null;
          if (parsed?.id && parsed?.email) {
            setUserStable(
              enrichUserWithCachedProfile({
                id: String(parsed.id),
                email: String(parsed.email),
                name: String(
                  parsed.name || parsed.email.split("@")[0] || "Sobat Takar"
                ),
                username: parsed.username ?? null,
                bio: parsed.bio ?? null,
                avatarUrl: parsed.avatarUrl ?? null,
                avatarPreset: parsed.avatarPreset ?? null,
              })
            );
            setStatus("authenticated");
            return;
          }
        }
      } catch {
        // Abaikan error localStorage
      }
      setUserStable(null);
      setStatus("unauthenticated");
      return;
    }

    let mounted = true;
    let settled = false;

    const cached = readCachedSupabaseSessionFromStorage();
    if (cached) {
      accessTokenRef.current = cached.accessToken;
      setUserStable(cached.user);
      setAccessToken(cached.accessToken);
      setStatus("authenticated");
      settled = true;
    }

    const safetyTimer = window.setTimeout(() => {
      if (!mounted || settled) return;
      settled = true;
      const fallbackCached = readCachedSupabaseSessionFromStorage();
      if (fallbackCached) {
        accessTokenRef.current = fallbackCached.accessToken;
        setUserStable(fallbackCached.user);
        setAccessToken(fallbackCached.accessToken);
        setStatus("authenticated");
      } else {
        setUserStable(null);
        setAccessToken(null);
        setStatus("unauthenticated");
      }
    }, 2200);

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!mounted) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        if (session?.user) {
          accessTokenRef.current = session.access_token;
          setUserStable(mapSupabaseSessionToUser(session));
          setAccessToken((prev) =>
            prev === session.access_token ? prev : session.access_token
          );
          setStatus("authenticated");
        } else {
          try {
            const devRaw = localStorage.getItem(DEV_FALLBACK_SESSION_KEY);
            if (devRaw) {
              const devParsed = JSON.parse(
                devRaw
              ) as Partial<TakarAuthUser> | null;
              if (devParsed?.id && devParsed?.email) {
                setUserStable(
                  enrichUserWithCachedProfile({
                    id: String(devParsed.id),
                    email: String(devParsed.email),
                    name: String(
                      devParsed.name ||
                        devParsed.email.split("@")[0] ||
                        "Sobat Takar"
                    ),
                    username: devParsed.username ?? null,
                    bio: devParsed.bio ?? null,
                    avatarUrl: devParsed.avatarUrl ?? null,
                    avatarPreset: devParsed.avatarPreset ?? null,
                  })
                );
                setStatus("authenticated");
                return;
              }
            }
          } catch {
            // Abaikan error storage
          }
          setUserStable(null);
          setAccessToken(null);
          setStatus("unauthenticated");
        }
      })
      .catch(() => {
        if (!mounted) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        if (!cached) {
          setUserStable(null);
          setAccessToken(null);
          setStatus("unauthenticated");
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      if (nextSession?.user) {
        accessTokenRef.current = nextSession.access_token;
        setUserStable(mapSupabaseSessionToUser(nextSession));
        setAccessToken((prev) =>
          prev === nextSession.access_token ? prev : nextSession.access_token
        );
        setStatus("authenticated");
      } else {
        try {
          const devRaw = localStorage.getItem(DEV_FALLBACK_SESSION_KEY);
          if (devRaw) return;
        } catch {
          // Abaikan
        }
        accessTokenRef.current = null;
        setUserStable(null);
        setAccessToken(null);
        setStatus("unauthenticated");
      }
    });

    return () => {
      mounted = false;
      window.clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, [setUserStable]);

  const isPublicRoute = PUBLIC_AUTH_ROUTES.has(pathname);

  React.useEffect(() => {
    if (status === "loading") return;

    if (status === "unauthenticated" && !isPublicRoute) {
      router.replace("/login");
    } else if (status === "authenticated" && isPublicRoute) {
      router.replace("/");
    }
  }, [status, isPublicRoute, router]);

  const userId = user?.id ?? "";

  // Referensi stabil per userId agar useEffect halaman tidak memicu re-fetch berulang
  const getAuthHeaders = React.useCallback((): Record<string, string> => {
    const token = accessTokenRef.current;
    if (token) {
      return {
        Authorization: `Bearer ${token}`,
      };
    }
    if (!isSupabaseClientConfigured() && userId) {
      return {
        "x-takar-dev-user-id": userId,
      };
    }
    if (userId.startsWith("dev-")) {
      return {
        "x-takar-dev-user-id": userId,
      };
    }
    return {};
  }, [userId]);

  const updateUserProfileLive = React.useCallback(
    (patch: Partial<Omit<TakarAuthUser, "id">>) => {
      setUserState((prev) => {
        if (!prev) return prev;
        const updated: TakarAuthUser = {
          ...prev,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.email !== undefined ? { email: patch.email } : {}),
          ...(patch.username !== undefined ? { username: patch.username } : {}),
          ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
          ...(patch.avatarUrl !== undefined
            ? { avatarUrl: patch.avatarUrl }
            : {}),
          ...(patch.avatarPreset !== undefined
            ? { avatarPreset: patch.avatarPreset }
            : {}),
        };
        try {
          const devRaw = localStorage.getItem(DEV_FALLBACK_SESSION_KEY);
          if (devRaw) {
            localStorage.setItem(
              DEV_FALLBACK_SESSION_KEY,
              JSON.stringify(updated)
            );
          }
        } catch {
          // Abaikan error storage
        }
        return isSameAuthUser(prev, updated) ? prev : updated;
      });

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(PROFILE_UPDATED_EVENT, { detail: patch })
        );
      }
    },
    []
  );

  const setDevFallbackSession = React.useCallback(
    (devUser: TakarAuthUser) => {
      const enriched = enrichUserWithCachedProfile(devUser);
      try {
        localStorage.setItem(
          DEV_FALLBACK_SESSION_KEY,
          JSON.stringify(enriched)
        );
      } catch {
        // Abaikan error storage
      }
      setUserStable(enriched);
      setStatus("authenticated");
    },
    [setUserStable]
  );

  const signOut = React.useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    try {
      localStorage.removeItem(DEV_FALLBACK_SESSION_KEY);
      sessionStorage.removeItem("takar_active_review_v1");
      sessionStorage.removeItem("takar_trigger_welcome_v1");
    } catch {
      // Abaikan error storage
    }
    accessTokenRef.current = null;
    setUserStable(null);
    setAccessToken(null);
    setStatus("unauthenticated");
    router.replace("/login");
  }, [router, setUserStable]);

  const contextValue = React.useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      status,
      getAuthHeaders,
      signOut,
      setDevFallbackSession,
      applySupabaseSession,
      updateUserProfileLive,
    }),
    [
      user,
      accessToken,
      status,
      getAuthHeaders,
      signOut,
      setDevFallbackSession,
      applySupabaseSession,
      updateUserProfileLive,
    ]
  );

  if (status === "loading") {
    if (isPublicRoute) {
      return (
        <AuthContext.Provider value={contextValue}>
          {children}
        </AuthContext.Provider>
      );
    }
    return (
      <AuthContext.Provider value={contextValue}>
        <BentoInlineLoader message="Memuat sesi nutrisimu..." />
      </AuthContext.Provider>
    );
  }

  if (status === "unauthenticated" && !isPublicRoute) {
    return (
      <AuthContext.Provider value={contextValue}>
        <BentoInlineLoader message="Mengarahkan ke halaman masuk..." />
      </AuthContext.Provider>
    );
  }

  if (status === "authenticated" && isPublicRoute) {
    return (
      <AuthContext.Provider value={contextValue}>
        <BentoInlineLoader message="Membuka Dashboard TAKAR..." />
      </AuthContext.Provider>
    );
  }

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus dipanggil di dalam <AuthProvider />.");
  }
  return ctx;
}
