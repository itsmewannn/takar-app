import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const TAKAR_AUTH_COOKIE_NAME = "takar-sb-access-token";

let browserClient: SupabaseClient | null = null;
let cookieSyncAttached = false;

function isForbiddenSecretKey(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith("sb_secret_") || lower.includes("service_role");
}

export function isSupabaseClientConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url.startsWith("https://") && !url.startsWith("http://")) {
    return false;
  }
  if (key.length <= 10 || isForbiddenSecretKey(key)) {
    return false;
  }
  return true;
}

function syncBrowserAuthCookie(accessToken: string | null) {
  if (typeof document === "undefined") return;
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";

  if (accessToken) {
    document.cookie = `${TAKAR_AUTH_COOKIE_NAME}=${encodeURIComponent(accessToken)}; Path=/; Max-Age=604800; SameSite=Lax${secureFlag}`;
  } else {
    document.cookie = `${TAKAR_AUTH_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
  }
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (rawKey && isForbiddenSecretKey(rawKey)) {
    throw new Error(
      "[TAKAR Security] Dilarang mengekspos service_role / sb_secret_ key ke browser!"
    );
  }

  if (!isSupabaseClientConfigured()) {
    return null;
  }

  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
      rawKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: "takar-supabase-auth-v1",
        },
      }
    );

    if (typeof window !== "undefined" && !cookieSyncAttached) {
      cookieSyncAttached = true;
      browserClient.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || !session?.access_token) {
          syncBrowserAuthCookie(null);
        } else {
          syncBrowserAuthCookie(session.access_token);
        }
      });
    }
  }

  return browserClient;
}
