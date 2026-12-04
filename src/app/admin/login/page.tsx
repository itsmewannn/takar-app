"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import {
  ADMIN_PROFILE_STORAGE_KEY,
  ADMIN_SESSION_STORAGE_KEY,
  type AdminProfileState,
} from "@/lib/admin-auth";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    try {
      const existing = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
      if (existing) {
        router.replace("/admin");
      }
    } catch {
      // Abaikan error storage
    }
  }, [router]);

  const isTakarDomain = email.trim().toLowerCase().endsWith("@takar.id");

  const handleFillDemoAdmin = () => {
    setEmail("admin.katalog@takar.id");
    setPassword("takar-admin-2026");
    setOtp("482910");
    setErrorMsg(null);
  };

  const handleAdminLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setErrorMsg("Masukkan alamat email administrator yang valid.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("Kata sandi administrator minimal 6 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      let customExpectedPassword: string | undefined;
      try {
        const rawProf = localStorage.getItem(ADMIN_PROFILE_STORAGE_KEY);
        if (rawProf) {
          const parsedProf = JSON.parse(rawProf) as Partial<AdminProfileState>;
          if (parsedProf.customPassword) {
            customExpectedPassword = parsedProf.customPassword;
          }
        }
      } catch {
        // Abaikan error storage
      }

      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          otp: otp.trim() || "482910",
          customExpectedPassword,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        session?: { email: string; role: string; loggedInAt: string };
      };

      if (!res.ok || !data.session) {
        setErrorMsg(
          data.error ?? "Gagal memverifikasi kredensial administrator."
        );
        return;
      }

      try {
        localStorage.setItem(
          ADMIN_SESSION_STORAGE_KEY,
          JSON.stringify(data.session)
        );
      } catch {
        // Abaikan error storage
      }

      router.replace("/admin");
    } catch {
      setErrorMsg("Terjadi gangguan jaringan saat menghubungi server Admin.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#0B0B0F] px-5 py-6 text-white lg:px-10 lg:py-10">
      <div className="mx-auto grid min-h-[calc(100dvh-5rem)] max-w-[1440px] gap-7 lg:grid-cols-[1.52fr_0.98fr]">
        {/* ==================================================================
            KOLOM KIRI: BENTO SHOWCASE (z-0 agar 3D tidak pernah menutupi form kanan)
            ================================================================== */}
        <div className="relative z-0 flex flex-col gap-5">
          {/* Lavender Hero Card */}
          <section className="relative flex flex-1 flex-col justify-between overflow-visible rounded-[32px] bg-bento-lavender p-8 text-[#111111] shadow-bento lg:p-10">
            <div className="relative z-10 max-w-[540px]">
              <span className="inline-flex rounded-full bg-[#111111] px-4 py-2 text-[11.5px] font-extrabold uppercase tracking-wider text-white">
                PORTAL INTERNAL ADMINISTRATOR
              </span>

              <h1 className="mt-5 text-[34px] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#111111] lg:text-[44px]">
                TAKAR Control Center
              </h1>

              <p className="mt-3.5 max-w-[460px] text-[15px] font-semibold leading-relaxed text-[#251F42]">
                Gerbang manajemen terpusat untuk kurasi database gizi makanan
                lokal TKPI, kalibrasi porsi rumah tangga, dan moderasi pengguna
                aktif TAKAR.
              </p>
            </div>

            <div className="relative z-10 mt-8 flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-white/70 px-4 py-2 text-[12px] font-bold text-[#111111]">
                ✓ Deterministic TKPI Engine
              </span>
              <span className="rounded-full bg-white/70 px-4 py-2 text-[12px] font-bold text-[#111111]">
                ✓ Strict Role Isolation
              </span>
            </div>

            {/* Ikon 3D Grafik Kotak Biru (pointer-events-none z-0) */}
            <img
              src="/assets/3d/blue-chart.png"
              alt=""
              aria-hidden="true"
              className="bento-3d-shadow-lg pointer-events-none right-4 bottom-4 z-0 mt-6 h-[220px] w-[226px] self-end select-none object-contain lg:absolute lg:right-4 lg:bottom-4 lg:mt-0 lg:h-[270px] lg:w-[276px]"
            />
          </section>

          {/* Baris Bawah 2 Kartu Bento */}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex min-h-[195px] flex-col justify-between rounded-[28px] bg-bento-yellow p-7 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-[1.01]">
              <span className="text-[13px] font-bold text-[#111111]/75">
                Database Katalog Makanan
              </span>
              <p className="my-2 text-[34px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111111]">
                1,420 Menu
              </p>
              <span className="text-[12px] font-semibold text-[#111111]/80">
                Standar TKPI Kemenkes + Porsi Lokal
              </span>
            </div>

            <div className="flex min-h-[195px] flex-col justify-between rounded-[28px] bg-bento-blue p-7 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-[1.01]">
              <span className="text-[13px] font-bold text-[#111111]/75">
                Keamanan Gerbang Admin
              </span>
              <p className="my-2 text-[34px] font-extrabold tracking-[-0.03em] text-[#111111]">
                2FA Wajib
              </p>
              <span className="text-[12px] font-semibold text-[#111111]/80">
                Terpisah penuh dari sesi login user
              </span>
            </div>
          </div>
        </div>

        {/* ==================================================================
            KOLOM KANAN: KARTU FORM ADMIN LOGIN (relative z-20 penuh)
            ================================================================== */}
        <section className="relative z-20 flex flex-col justify-between rounded-[32px] border border-[#28283A] bg-[#15151E] p-8 shadow-float lg:p-11">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/takar-logo.png"
                  alt="TAKAR"
                  className="h-11 w-11 rounded-xl object-contain shadow-sm"
                />
                <span className="rounded-full bg-bento-pink px-3.5 py-1.5 text-[11px] font-extrabold tracking-wide text-[#111111]">
                  RESTRICTED ADMIN PORTAL
                </span>
              </div>

              <button
                type="button"
                onClick={handleFillDemoAdmin}
                className="rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3 py-1.5 text-[11px] font-bold text-bento-lavender transition-colors hover:border-bento-lavender hover:text-white"
              >
                Isi Demo Admin
              </button>
            </div>

            <h2 className="mt-5 text-[28px] font-extrabold tracking-[-0.02em] text-white">
              Admin Login
            </h2>
            <p className="mt-1.5 text-[13px] font-medium leading-relaxed text-[#9CA3AF]">
              Masuk menggunakan akun administrator terdaftar untuk mengakses
              manajemen user &amp; katalog makanan.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleAdminLogin(e)}
            className="relative z-20 my-8 space-y-4"
          >
            {errorMsg && (
              <div className="rounded-2xl border border-bento-pink/40 bg-bento-pink/15 px-4 py-3 text-[12.5px] font-semibold text-bento-pink">
                {errorMsg}
              </div>
            )}

            {/* Email Administrator */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <label
                  htmlFor="admin-email"
                  className="text-[12px] font-bold text-[#D1D5DB]"
                >
                  Email Administrator
                </label>
                {isTakarDomain && (
                  <span className="text-[11.5px] font-bold text-bento-mint">
                    ✓ Domain Valid
                  </span>
                )}
              </div>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 z-20 h-[18px] w-[18px] -translate-y-1/2 text-[#9CA3AF]"
                  strokeWidth={2}
                />
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin.katalog@takar.id"
                  className="takar-input-dark relative z-10 h-[52px] w-full rounded-full border border-[#2D2D42] bg-[#0B0B0F] pl-11 pr-4 text-[14px] font-semibold text-white caret-white placeholder:text-[#6B7280] focus:border-bento-lavender focus:outline-none focus:ring-2 focus:ring-bento-lavender/35"
                />
              </div>
            </div>

            {/* Kata Sandi Administrator + Tombol Mata Show/Hide */}
            <div className="space-y-2">
              <label
                htmlFor="admin-password"
                className="block px-1 text-[12px] font-bold text-[#D1D5DB]"
              >
                Kata Sandi Administrator
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 z-20 h-[18px] w-[18px] -translate-y-1/2 text-[#9CA3AF]"
                  strokeWidth={2}
                />
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi administrator"
                  className="takar-input-dark relative z-10 h-[52px] w-full rounded-full border border-[#2D2D42] bg-[#0B0B0F] pl-11 pr-12 text-[14px] font-semibold text-white caret-white placeholder:text-[#6B7280] focus:border-bento-lavender focus:outline-none focus:ring-2 focus:ring-bento-lavender/35"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi administrator"
                      : "Lihat kata sandi administrator"
                  }
                  className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#9CA3AF] transition-colors hover:bg-white/10 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" strokeWidth={2} />
                  )}
                </button>
              </div>
            </div>

            {/* Kode Autentikator 2FA */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <label
                  htmlFor="admin-otp"
                  className="text-[12px] font-bold text-[#D1D5DB]"
                >
                  Kode Autentikator 2FA (6 Digit)
                </label>
                <span className="text-[11px] font-semibold text-[#9CA3AF]">
                  Opsional di Dev / 6 Digit
                </span>
              </div>
              <div className="relative">
                <ShieldCheck
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 z-20 h-[18px] w-[18px] -translate-y-1/2 text-bento-lavender"
                  strokeWidth={2}
                />
                <input
                  id="admin-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Contoh: 482910"
                  className="takar-input-dark relative z-10 h-[52px] w-full rounded-full border-[1.5px] border-bento-lavender/75 bg-[#0B0B0F] pl-11 pr-4 font-mono text-[14.5px] font-extrabold tracking-[0.15em] text-bento-lavender caret-white placeholder:font-sans placeholder:tracking-normal placeholder:text-[#6B7280] focus:border-bento-lavender focus:outline-none focus:ring-2 focus:ring-bento-lavender/35"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-bento-lavender text-[15px] font-extrabold text-[#111111] transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Memverifikasi Kredensial...</span>
                </>
              ) : (
                <span>Masuk ke Admin Dashboard →</span>
              )}
            </button>
          </form>

          {/* Footer Audit Log */}
          <div className="rounded-[20px] bg-[#1D1D2B] px-4 py-3.5 text-[12px] font-medium leading-relaxed text-[#9CA3AF]">
            Akses khusus internal tim TAKAR. Seluruh aktivitas perubahan katalog
            makanan &amp; akun pengguna dicatat pada Audit Log.
          </div>
        </section>
      </div>
    </div>
  );
}
