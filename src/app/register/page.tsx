"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
  User,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { TRIGGER_LOADING_EVENT } from "@/components/SplashScreen";
import { useThemeMode } from "@/components/ThemeProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const GOAL_TARGET_PRESETS = {
  Cutting: {
    daily_kcal: 1750,
    daily_protein_g: 135,
    daily_carbs_g: 165,
    daily_fat_g: 52,
  },
  Rekomposisi: {
    daily_kcal: 2200,
    daily_protein_g: 135,
    daily_carbs_g: 240,
    daily_fat_g: 65,
  },
  Bulking: {
    daily_kcal: 2650,
    daily_protein_g: 145,
    daily_carbs_g: 330,
    daily_fat_g: 75,
  },
} as const;

type GoalKey = keyof typeof GOAL_TARGET_PRESETS;

export default function RegisterPage() {
  const router = useRouter();
  const { setDevFallbackSession, applySupabaseSession } = useAuth();
  const { theme, toggleTheme } = useThemeMode();

  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [selectedGoal, setSelectedGoal] =
    React.useState<GoalKey>("Rekomposisi");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanName = fullName.trim() || "Sobat Takar";
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMessage("Masukkan alamat email yang valid.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Kata sandi minimal 6 karakter.");
      return;
    }

    setLoading(true);
    try {
      const targetPreset = GOAL_TARGET_PRESETS[selectedGoal];
      const supabase = getSupabaseBrowserClient();

      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
              goal_mode: selectedGoal,
            },
          },
        });

        if (error) {
          setErrorMessage(
            error.message || "Gagal mendaftarkan akun TAKAR. Coba email lain."
          );
          return;
        }

        if (data.user?.id) {
          localStorage.setItem(
            `takar_target_v2_${data.user.id}`,
            JSON.stringify({
              id: data.user.id,
              user_id: data.user.id,
              ...targetPreset,
            })
          );
        }

        if (data.session?.access_token) {
          applySupabaseSession(data.session);
          await fetch("/api/targets", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${data.session.access_token}`,
            },
            body: JSON.stringify(targetPreset),
          }).catch(() => undefined);

          try {
            sessionStorage.setItem("takar_trigger_welcome_v1", "1");
          } catch {
            // Abaikan error sessionStorage
          }

          window.dispatchEvent(
            new CustomEvent(TRIGGER_LOADING_EVENT, {
              detail: {
                message: "Menyiapkan profil nutrisimu...",
                durationMs: 1100,
              },
            })
          );
          router.replace("/");
          return;
        }

        setInfoMessage(
          "Akun TAKAR berhasil dibuat! Silakan cek kotak masuk emailmu untuk konfirmasi lalu masuk."
        );
        return;
      }

      const devUserId = `dev-${cleanEmail.replace(/[^a-z0-9]/g, "-")}`;
      setDevFallbackSession({
        id: devUserId,
        email: cleanEmail,
        name: cleanName,
      });

      localStorage.setItem(
        `takar_target_v2_${devUserId}`,
        JSON.stringify({
          id: devUserId,
          user_id: devUserId,
          ...targetPreset,
        })
      );

      await fetch("/api/targets", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-takar-dev-user-id": devUserId,
        },
        body: JSON.stringify(targetPreset),
      }).catch(() => undefined);

      try {
        sessionStorage.setItem("takar_trigger_welcome_v1", "1");
      } catch {
        // Abaikan error sessionStorage
      }

      window.dispatchEvent(
        new CustomEvent(TRIGGER_LOADING_EVENT, {
          detail: {
            message: "Menyiapkan profil nutrisimu...",
            durationMs: 1100,
          },
        })
      );
      router.replace("/");
    } catch {
      setErrorMessage("Terjadi kendala saat membuat akun TAKAR.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col justify-between overflow-x-hidden bg-canvas px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,calc(env(safe-area-inset-top)+0.75rem))] transition-colors duration-200">
      {/* Header */}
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

      <main className="relative z-20 my-auto py-4">
        <section className="relative overflow-visible rounded-[28px] bg-bento-yellow p-5 pr-24 text-[#111111] shadow-bento">
          <span className="inline-flex rounded-full bg-white/70 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[#111111]">
            Akun Baru TAKAR
          </span>
          <h1 className="mt-2 text-[23px] font-extrabold leading-tight tracking-[-0.03em] text-[#111111]">
            Daftar Akun TAKAR
          </h1>
          <p className="mt-1 text-[12px] font-semibold leading-relaxed text-[#111111]/80">
            Mulai kalibrasi target protein &amp; kalori harianmu berbasis TKPI.
          </p>

          <img
            src="/assets/3d/food-bowl.png"
            alt=""
            aria-hidden="true"
            className="bento-3d-shadow pointer-events-none absolute -right-2 bottom-3 z-0 h-[72px] w-[110px] select-none object-contain"
          />
        </section>

        <section className="relative z-20 mt-4 rounded-[28px] border border-hairline bg-surface p-5 shadow-soft">
          <form onSubmit={(e) => void handleRegister(e)} className="space-y-3.5">
            {/* Nama Panggilan */}
            <div className="space-y-1.5">
              <label
                htmlFor="takar-register-name"
                className="block px-1 text-[12px] font-bold text-ink"
              >
                Nama Panggilan
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 z-20 h-[18px] w-[18px] -translate-y-1/2 text-ink-secondary"
                  strokeWidth={2}
                />
                <input
                  id="takar-register-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Najwan"
                  className="takar-input-adaptive relative z-10 h-12 w-full rounded-full border border-hairline bg-[#F4F4FA] pl-11 pr-4 text-[14px] font-semibold text-[#111111] caret-[#111111] placeholder:text-[#6B6B78] focus:border-bento-lavender focus:bg-white focus:outline-none focus:ring-2 focus:ring-bento-lavender/40 dark:bg-[#0B0B0F] dark:text-[#FFFFFF] dark:caret-[#FFFFFF] dark:placeholder:text-[#9CA3AF] dark:focus:bg-[#0B0B0F]"
                />
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <label
                htmlFor="takar-register-email"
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
                  id="takar-register-email"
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

            {/* Kata Sandi + Ikon Mata */}
            <div className="space-y-1.5">
              <label
                htmlFor="takar-register-password"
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
                  id="takar-register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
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

            {/* Pilihan Program Awal */}
            <div className="space-y-1.5">
              <span className="block px-1 text-[12px] font-bold text-ink">
                Program Awal Pilihanmu
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-full border border-hairline bg-canvas p-1">
                {(Object.keys(GOAL_TARGET_PRESETS) as GoalKey[]).map(
                  (goalKey) => {
                    const active = selectedGoal === goalKey;
                    return (
                      <button
                        key={goalKey}
                        type="button"
                        onClick={() => setSelectedGoal(goalKey)}
                        className={[
                          "h-9 rounded-full text-[12px] font-extrabold transition-all",
                          active
                            ? "bg-bento-lavender text-[#111111] shadow-sm"
                            : "text-ink-secondary hover:text-ink",
                        ].join(" ")}
                      >
                        {goalKey}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {errorMessage ? (
              <p className="rounded-2xl bg-bento-pink/25 px-4 py-2.5 text-[12.5px] font-bold text-ink">
                {errorMessage}
              </p>
            ) : null}

            {infoMessage ? (
              <div className="space-y-2 rounded-2xl bg-bento-mint/35 p-3.5 text-[12.5px] font-bold text-ink">
                <p>{infoMessage}</p>
                <Link
                  href="/login"
                  className="inline-flex h-9 w-full items-center justify-center rounded-full bg-[#111111] text-[12px] font-extrabold text-white"
                >
                  Ke Halaman Masuk TAKAR
                </Link>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-6 text-[14.5px] font-extrabold text-white shadow-soft transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65 dark:bg-white dark:text-[#111111]"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.3} />
                  <span>Membuat Akun...</span>
                </>
              ) : (
                <>
                  <span>Daftar Akun TAKAR</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.3} />
                </>
              )}
            </button>
          </form>

          <div className="mt-4 border-t border-hairline pt-3.5 text-center">
            <p className="text-[12.5px] font-medium text-ink-secondary">
              Sudah punya akun?{" "}
              <Link
                href="/login"
                className="font-extrabold text-ink underline decoration-bento-lavender decoration-2 underline-offset-4 hover:opacity-80"
              >
                Masuk ke TAKAR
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
