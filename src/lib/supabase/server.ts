import { createClient, type SupabaseClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
  throw new Error(
    "[TAKAR Security] src/lib/supabase/server.ts hanya boleh diimpor di sisi server."
  );
}

const TAKAR_AUTH_COOKIE_NAME = "takar-sb-access-token";

export function isSupabaseServerConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url.startsWith("https://") && !url.startsWith("http://")) {
    return false;
  }
  if (
    key.length <= 10 ||
    key.toLowerCase().startsWith("sb_secret_") ||
    key.toLowerCase().includes("service_role")
  ) {
    return false;
  }
  return true;
}

/**
 * Membuat Supabase client server-side yang selalu tunduk pada Row Level Security (RLS)
 * menggunakan Publishable / Anon Key + Bearer JWT user yang sedang login (tanpa service_role).
 */
export function getSupabaseServerClient(
  accessToken?: string
): SupabaseClient | null {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      ...(accessToken
        ? {
            global: {
              headers: {
                Authorization: `Bearer ${accessToken}`,
              },
            },
          }
        : {}),
    }
  );
}

function readAccessTokenFromRequest(request: Request): string {
  const authHeader = request.headers.get("authorization") ?? "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  const cookieHeader = request.headers.get("cookie") ?? "";
  if (!cookieHeader) return "";
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx === -1) continue;
    const name = pair.slice(0, eqIdx).trim();
    if (name === TAKAR_AUTH_COOKIE_NAME) {
      try {
        return decodeURIComponent(pair.slice(eqIdx + 1).trim());
      } catch {
        return pair.slice(eqIdx + 1).trim();
      }
    }
  }
  return "";
}

export interface AuthenticatedRequestContext {
  supabase: SupabaseClient | null;
  userId: string;
  email?: string;
}

export interface AuthenticatedAdminContext extends AuthenticatedRequestContext {
  role: "admin";
}

/**
 * Memverifikasi identitas user dari Bearer JWT atau cookie sesi Supabase
 * (seluruh query berikutnya otomatis terisolasi oleh RLS per auth.uid()).
 */
export async function getAuthenticatedRequestContext(
  request: Request
): Promise<AuthenticatedRequestContext | null> {
  const bearerToken = readAccessTokenFromRequest(request);

  if (isSupabaseServerConfigured()) {
    if (!bearerToken) {
      return null;
    }

    const supabase = getSupabaseServerClient(bearerToken);
    if (!supabase) {
      return null;
    }

    const { data, error } = await supabase.auth.getUser(bearerToken);
    if (error || !data.user?.id) {
      return null;
    }

    return {
      supabase,
      userId: data.user.id,
      email: data.user.email ?? undefined,
    };
  }

  // Fallback hanya saat NEXT_PUBLIC_SUPABASE_URL belum dikonfigurasi
  const devUserId = request.headers.get("x-takar-dev-user-id")?.trim();
  if (!devUserId) {
    return null;
  }

  return {
    supabase: null,
    userId: devUserId,
  };
}

/**
 * Memverifikasi bahwa pemanggil memiliki role = 'admin' di tabel public.profiles.
 */
export async function getAuthenticatedAdminContext(
  request: Request
): Promise<AuthenticatedAdminContext | null> {
  const ctx = await getAuthenticatedRequestContext(request);
  if (!ctx?.supabase) return null;

  const { data: profileRow, error } = await ctx.supabase
    .from("profiles")
    .select("role")
    .eq("id", ctx.userId)
    .maybeSingle();

  if (error || profileRow?.role !== "admin") {
    return null;
  }

  return {
    ...ctx,
    role: "admin",
  };
}
