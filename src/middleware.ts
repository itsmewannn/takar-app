import { NextResponse, type NextRequest } from "next/server";

const TAKAR_AUTH_COOKIE_NAME = "takar-sb-access-token";

/**
 * Next.js Middleware — Keamanan Header, Validasi Konfigurasi Supabase (lbihxxbhtzcmkfrabzsm),
 * serta penerusan token autentikasi secara aman tanpa pernah memakai service_role key.
 */
export async function middleware(request: NextRequest) {
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  // Cegah kebocoran apabila seseorang tidak sengaja mengisi secret/service_role key di NEXT_PUBLIC_
  if (
    publicKey.toLowerCase().startsWith("sb_secret_") ||
    publicKey.toLowerCase().includes("service_role")
  ) {
    return NextResponse.json(
      {
        error:
          "Konfigurasi diblokir: NEXT_PUBLIC_SUPABASE_ANON_KEY tidak boleh berisi service_role / secret key.",
      },
      { status: 500 }
    );
  }

  const requestHeaders = new Headers(request.headers);
  const cookieToken = request.cookies.get(TAKAR_AUTH_COOKIE_NAME)?.value?.trim();

  // Teruskan token dari cookie ke header Authorization untuk Route Handlers /api/* bila belum ada
  if (
    cookieToken &&
    request.nextUrl.pathname.startsWith("/api/") &&
    !requestHeaders.has("authorization")
  ) {
    requestHeaders.set("authorization", `Bearer ${cookieToken}`);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Security headers standar produksi (tetap mengizinkan kamera perangkat sendiri untuk /scan)
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=()");

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicon-32x32.png|apple-touch-icon.png|icon.png|apple-icon.png|manifest.json|icons/|assets/).*)",
  ],
};
