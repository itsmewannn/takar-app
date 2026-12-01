"use client";

import * as React from "react";

export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("[TAKAR UI Boundary]", error);
  }, [error]);

  const handleResetWithCleanCache = () => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith("takar_target_") ||
            key.startsWith("takar_profile_") ||
            key.startsWith("takar_meals_"))
        ) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Abaikan error storage
    }
    reset();
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center text-ink">
      <div className="w-full max-w-[360px] rounded-[28px] bg-bento-lavender p-6 text-[#111111] shadow-bento">
        <span className="inline-flex rounded-full bg-white/75 px-3 py-1 text-[11px] font-extrabold text-[#111111]">
          Pemulihan Otomatis TAKAR
        </span>
        <h2 className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">
          Menyegarkan Tampilan Dashboard
        </h2>
        <p className="mt-1.5 text-[12.5px] font-semibold leading-relaxed text-[#251F42]">
          Data sesi lokal sedang disesuaikan ulang agar seluruh kartu Bento
          tampil optimal.
        </p>

        <button
          type="button"
          onClick={handleResetWithCleanCache}
          className="mt-4 flex h-11 w-full items-center justify-center rounded-full bg-[#111111] text-[13px] font-extrabold text-white transition-transform hover:scale-[1.01] active:scale-[0.99]"
        >
          Muat Ulang Dashboard
        </button>
      </div>
    </div>
  );
}
