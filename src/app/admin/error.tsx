"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AdminErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("[TAKAR Admin ErrorBoundary]", error);
  }, [error]);

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#0B0B0F] p-6 text-white">
      <div className="w-full max-w-[440px] rounded-[28px] border border-[#28283A] bg-[#15151E] p-6 text-center shadow-float">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-bento-yellow text-[#111111]">
          <AlertTriangle className="h-6 w-6" strokeWidth={2.2} />
        </div>

        <h1 className="mt-4 text-[18px] font-extrabold tracking-tight text-white">
          Gangguan di Portal Admin
        </h1>
        <p className="mt-1.5 text-[12.5px] font-medium leading-relaxed text-[#9CA3AF]">
          Terjadi kesalahan saat memuat modul manajemen. Sesi administrator Anda
          tetap aman.
        </p>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-bento-mint px-4 text-[12.5px] font-extrabold text-[#111111] transition-transform hover:scale-102 active:scale-98"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={2.3} />
            <span>Muat Ulang</span>
          </button>
          <Link
            href="/admin/login"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-[#2E2E42] px-4 text-[12.5px] font-bold text-[#D1D5DB] hover:text-white"
          >
            Ke Login Admin
          </Link>
        </div>
      </div>
    </div>
  );
}
