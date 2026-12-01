"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Moon, Sun } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { TRIGGER_LOADING_EVENT } from "@/components/SplashScreen";
import { useThemeMode } from "@/components/ThemeProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const { setDevFallbackSession, applySupabaseSession } = useAuth();
  const { theme, toggleTheme } = useThemeMode();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMessage("Masukkan alamat email yang valid terlebih dahulu.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Kata sandi minimal terdiri dari 6 karakter.");
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();

      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setErrorMessage(
            error.message === "Invalid login credentials"
              ? "Email atau kata sandi belum sesuai. Silakan periksa kembali."
              : error.message.toLowerCase().includes("email not confirmed")
                ? "Email belum diverifikasi. Silakan cek kotak masuk emailmu terlebih dahulu."
                : "Gagal masuk ke akun TAKAR. Pastikan email dan kata sandi benar."
          );
          return;
        }

        if (data.session) {
          applySupabaseSession(data.session);
        }
      } else {
        const deterministicDevId = `dev-${trimmedEmail.replace(/[^a-z0-9]/g, "-")}`;
        const fallbackName = trimmedEmail.split("@")[0] || "Sobat Takar";
        setDevFallbackSession({
          id: deterministicDevId,
          email: trimmedEmail,
          name: fallbackName,
        });
      }

      try {
        sessionStorage.setItem("takar_trigger_welcome_v1", "1");
      } catch {
        // Abaikan bila sessionStorage dibatasi
      }

      window.dispatchEvent(
        new CustomEvent(TRIGGER_LOADING_EVENT, {
          detail: {
            message: "Membuka Dashboard TAKAR...",
            durationMs: 600,
          },
        })
      );
      router.replace("/");
    } catch {
      setErrorMessage("Terjadi kendala koneksi. Silakan coba sesaat lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col justify-between overflow-x-hidden bg-canvas px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,calc(env(safe-area-inset-top)+0.75rem))] transition-colors duration-200">
      {/* Top Bar Brand & Theme Toggle */}
      <header className="relative z-20 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bento-yellow text-[14px] font-extrabold text-[#111111]">
            TK
          </span>
          <span className="text-[17px] font-extrabold tracking-[-0.03em] text-ink">
            TAKAR
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={
            theme === "dark" ? "Aktifkan Light Mode" : "Aktifkan Dark Mode"
          }
          className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-surface text-ink transition-transform hover:scale-105 active:scale-95"
        >
          {theme === "dark" ? (
            <Sun className="h-[18px] w-[18px] text-bento-yellow" strokeWidth={2} />
          ) : (
            <Moon className="h-[17px] w-[17px]" strokeWidth={2} />
          )}
        </button>
      </header>

      <main className="relative z-20 my-auto py-5">
        {/* Bento Hero Banner (Pointer-Events-None pada Aset 3D) */}
        <section className="relative overflow-visible rounded-[28px] bg-bento-lavender p-5 pr-24 text-[#111111] shadow-bento">
          <span className="inline-flex rounded-full bg-white/65 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[#111111]">
            Asisten Nutrisi Lokal TKPI
          </span>
          <h1 className="mt-2.5 text-[24px] font-extrabold leading-tight tracking-[-0.03em] text-[#111111]">
            Masuk ke TAKAR
          </h1>
          <p className="mt-1 text-[12.5px] font-semibold leading-relaxed text-[#251F42]">
            Pantau kalori, protein &amp; hidrasi harianmu dengan presisi tanpa
            tebak-tebakan.
          </p>

          <img
            src="/assets/3d/robot-ai.png"
            alt=""
            aria-hidden="true"
            className="bento-3d-shadow pointer-events-none absolute -right-2 -top-4 z-0 h-[112px] w-[88px] select-none object-contain"
          />
        </section>

        {/* Form Login Utama (z-20 eksplisit agar bebas dari elemen dekoratif) */}
        <section className="relative z-20 mt-4 rounded-[28px] border border-hairline bg-surface p-5 shadow-soft">
          <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
            {/* Input Email */}
            <div className="space-y-1.5">
              <label
                htmlFor="takar-login-email"
                className="block px-1 text-[12px] font-bold text-ink"
              >
                Alamat Email
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 z-20 h-[18px] w-[18px] -translate-y-1/2 text-ink-secondary"
                  strokeWidth={2}
                />
                <input
                  id="takar-login-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="takar-input-adaptive relative z-10 h-12 w-full rounded-full border border-hairline bg-[#F4F4FA] pl-11 pr-4 text-[14px] font-semibold text-[#111111] caret-[#111111] placeholder:text-[#6B6B78] focus:border-bento-lavender focus:bg-white focus:outline-none focus:ring-2 focus:ring-bento-lavender/40 dark:bg-[#0B0B0F] dark:text-[#FFFFFF] dark:caret-[#FFFFFF] dark:placeholder:text-[#9CA3AF] dark:focus:bg-[#0B0B0F]"
                />
              </div>
            </div>

            {/* Input Kata Sandi + Tombol Mata Show/Hide */}
            <div className="space-y-1.5">
              <label
                htmlFor="takar-login-password"
                className="block px-1 text-[12px] font-bold text-ink"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 z-20 h-[18px] w-[18px] -translate-y-1/2 text-ink-secondary"
                  strokeWidth={2}
                />
                <input
                  id="takar-login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="takar-input-adaptive relative z-10 h-12 w-full rounded-full border border-hairline bg-[#F4F4FA] pl-11 pr-12 text-[14px] font-semibold text-[#111111] caret-[#111111] placeholder:text-[#6B6B78] focus:border-bento-lavender focus:bg-white focus:outline-none focus:ring-2 focus:ring-bento-lavender/40 dark:bg-[#0B0B0F] dark:text-[#FFFFFF] dark:caret-[#FFFFFF] dark:placeholder:text-[#9CA3AF] dark:focus:bg-[#0B0B0F]"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"
                  }
                  className="absolute right-2.5 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="h-[17px] w-[17px]" strokeWidth={2} />
                  ) : (
                    <Eye className="h-[17px] w-[17px]" strokeWidth={2} />
                  )}
                </button>
              </div>
            </div>

            {errorMessage ? (
              <p className="rounded-2xl bg-bento-pink/25 px-4 py-2.5 text-[12.5px] font-bold text-ink">
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-6 text-[14.5px] font-extrabold text-white shadow-soft transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65 dark:bg-white dark:text-[#111111]"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.3} />
                  <span>Memproses Masuk...</span>
                </>
              ) : (
                <>
                  <span>Masuk ke TAKAR</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.3} />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 border-t border-hairline pt-4 text-center">
            <p className="text-[12.5px] font-medium text-ink-secondary">
              Belum punya akun?{" "}
              <Link
                href="/register"
                className="font-extrabold text-ink underline decoration-bento-lavender decoration-2 underline-offset-4 hover:opacity-80"
              >
                Daftar Akun TAKAR
              </Link>
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-20 text-center text-[11px] font-medium text-ink-secondary">
        TAKAR • Kalibrasi Makro &amp; Protein Makanan Lokal Indonesia
      </footer>
    </div>
  );
}
