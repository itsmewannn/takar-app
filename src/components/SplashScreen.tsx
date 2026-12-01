"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

export const SPLASH_SESSION_KEY = "takar_splash_seen_v1";
export const SPLASH_COMPLETE_EVENT = "takar:splash-complete";
export const TRIGGER_LOADING_EVENT = "takar:trigger-loading";

export interface TriggerLoadingDetail {
  message?: string;
  durationMs?: number;
}

export interface SplashScreenProps {
  onComplete?: () => void;
}

/**
 * Komponen Loader Inline bertema Modern Playful Bento Grid
 * (dipakai saat verifikasi/pengalihan sesi singkat agar tidak pernah muncul layar hitam kosong).
 */
export function BentoInlineLoader({
  message = "Menyiapkan Dashboard TAKAR...",
}: {
  message?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh w-full flex-col items-center justify-center bg-canvas px-6 text-ink transition-colors duration-200"
    >
      {/* Mini Animated Bento Grid 2x2 */}
      <div className="grid grid-cols-2 gap-2.5 rounded-[26px] border border-hairline bg-surface p-3.5 shadow-bento">
        <span className="h-9 w-9 animate-pulse rounded-2xl bg-bento-lavender" />
        <span
          className="h-9 w-9 animate-pulse rounded-2xl bg-bento-blue"
          style={{ animationDelay: "120ms" }}
        />
        <span
          className="h-9 w-9 animate-pulse rounded-2xl bg-bento-yellow"
          style={{ animationDelay: "240ms" }}
        />
        <span
          className="h-9 w-9 animate-pulse rounded-2xl bg-bento-pink"
          style={{ animationDelay: "360ms" }}
        />
      </div>

      {/* Brand Pill & Copy */}
      <div className="mt-5 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-bento-yellow text-[11px] font-extrabold text-[#111111]">
          TK
        </span>
        <span className="text-[20px] font-extrabold tracking-[-0.03em] text-ink">
          TAKAR
        </span>
      </div>

      <p className="mt-1.5 text-[12.5px] font-semibold text-ink-secondary">
        {message}
      </p>

      {/* Pill Progress Indicator */}
      <div className="mt-4 h-2 w-40 overflow-hidden rounded-full bg-subtle">
        <div className="h-full w-2/3 animate-pulse rounded-full bg-bento-lavender" />
      </div>
    </div>
  );
}

/**
 * Splash / Transition Screen Modern Playful Bento Grid:
 * - Light Mode: #FFFFFF | Dark Mode: #0B0B0F
 * - Aksen: Lavender (#B8A4FF), Warm Yellow (#FFC145), Sky Blue (#93C5FD), Soft Pink (#FF85B3)
 * - Cepat (~650ms) dan memiliki hard-timeout otomatis agar tidak pernah menahan render halaman utama.
 */
export function SplashScreen({ onComplete }: SplashScreenProps) {
  const pathname = usePathname();
  const isAuthPage = pathname === "/login" || pathname === "/register";

  const [visible, setVisible] = React.useState(false);
  const [exiting, setExiting] = React.useState(false);
  const [microCopy, setMicroCopy] = React.useState(
    "Menyiapkan takaran nutrisimu..."
  );

  const timersRef = React.useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearAllTimers = React.useCallback(() => {
    for (const t of timersRef.current) {
      clearTimeout(t);
    }
    timersRef.current = [];
  }, []);

  const runSequence = React.useCallback(
    (durationMs = 380, customMessage?: string) => {
      clearAllTimers();
      const safeDuration = Math.min(680, Math.max(280, durationMs));

      setExiting(false);
      setVisible(true);
      setMicroCopy(customMessage ?? "Menyiapkan takaran nutrisimu...");

      const tExit = setTimeout(() => {
        setExiting(true);
      }, Math.max(160, safeDuration - 150));

      const tDone = setTimeout(() => {
        try {
          sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
        } catch {
          // Abaikan bila sessionStorage dibatasi
        }
        setVisible(false);
        setExiting(false);
        window.dispatchEvent(new CustomEvent(SPLASH_COMPLETE_EVENT));
        onComplete?.();
      }, safeDuration);

      timersRef.current = [tExit, tDone];
    },
    [clearAllTimers, onComplete]
  );

  React.useEffect(() => {
    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    } catch {
      alreadySeen = false;
    }

    if (!isAuthPage && !alreadySeen) {
      runSequence(360, "Menyiapkan takaran nutrisimu...");
    }

    const handleCustomTrigger = (evt: Event) => {
      const custom = evt as CustomEvent<TriggerLoadingDetail | undefined>;
      runSequence(
        custom.detail?.durationMs ?? 620,
        custom.detail?.message ?? "Membuka Dashboard TAKAR..."
      );
    };

    window.addEventListener(TRIGGER_LOADING_EVENT, handleCustomTrigger);

    return () => {
      clearAllTimers();
      window.removeEventListener(TRIGGER_LOADING_EVENT, handleCustomTrigger);
    };
  }, [isAuthPage, runSequence, clearAllTimers]);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Memuat aplikasi TAKAR"
      className={[
        "pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-black/25 backdrop-blur-xs transition-opacity duration-200 ease-out dark:bg-black/50",
        exiting ? "opacity-0" : "opacity-100",
      ].join(" ")}
    >
      <div
        className={[
          "relative flex h-dvh w-full max-w-[430px] flex-col items-center justify-center overflow-hidden bg-[#FFFFFF] px-6 text-[#111111] transition-transform duration-200 dark:bg-[#0B0B0F] dark:text-[#FFFFFF]",
          exiting ? "scale-[1.02]" : "scale-100",
        ].join(" ")}
      >
        {/* Dekorasi Ambient Pastel Halus (Bento Palette, Tanpa Hijau Lama) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-bento-lavender/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-bento-blue/20 blur-3xl"
        />

        {/* Animated Bento Grid Loader Card */}
        <div className="relative flex flex-col items-center">
          <div className="grid grid-cols-2 gap-3 rounded-[30px] border border-[#E5E5F0] bg-[#F7F7FB] p-4 shadow-bento dark:border-[#262636] dark:bg-[#16161E]">
            <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-bento-lavender text-[14px] font-extrabold text-[#111111]">
              TK
            </div>
            <div
              className="h-12 w-12 animate-pulse rounded-2xl bg-bento-yellow"
              style={{ animationDelay: "100ms" }}
            />
            <div
              className="h-12 w-12 animate-pulse rounded-2xl bg-bento-blue"
              style={{ animationDelay: "200ms" }}
            />
            <div
              className="h-12 w-12 animate-pulse rounded-2xl bg-bento-pink"
              style={{ animationDelay: "300ms" }}
            />
          </div>

          {/* Brand Title */}
          <div className="mt-5 flex items-center gap-2">
            <span className="rounded-full bg-bento-lavender px-3 py-0.5 text-[11px] font-extrabold text-[#111111]">
              BENTO UI
            </span>
            <span className="text-[24px] font-extrabold tracking-[-0.03em]">
              TAKAR
            </span>
          </div>

          <p className="mt-1.5 text-[12.5px] font-semibold text-[#6B6B78] dark:text-[#9CA3AF]">
            {microCopy}
          </p>

          {/* Pulsing Bento Pill Bar */}
          <div className="mt-4 flex items-center gap-1.5">
            <span className="h-2 w-8 animate-pulse rounded-full bg-bento-lavender" />
            <span
              className="h-2 w-5 animate-pulse rounded-full bg-bento-yellow"
              style={{ animationDelay: "120ms" }}
            />
            <span
              className="h-2 w-5 animate-pulse rounded-full bg-bento-blue"
              style={{ animationDelay: "240ms" }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
