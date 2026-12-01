"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";

const STEPS = [
  "Membaca skala sendok & piring...",
  "Mengenali jenis lauk & cara masak...",
  "Menghitung nutrisi via tabel TKPI...",
] as const;

export interface AnalyzingStepperProps {
  previewUrl?: string | null;
}

export function AnalyzingStepper({ previewUrl }: AnalyzingStepperProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setActiveIndex(1), 550);
    const t2 = setTimeout(() => setActiveIndex(2), 1200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-canvas p-5 text-ink">
      <div className="flex items-center justify-between pt-2">
        <div>
          <span className="inline-flex rounded-full bg-bento-lavender px-3 py-1 text-[11px] font-extrabold text-[#111111]">
            Kalibrasi TKPI
          </span>
          <h1 className="mt-2 text-[22px] font-extrabold tracking-[-0.03em] text-ink">
            Memproses Piringmu
          </h1>
        </div>
        <img
          src="/assets/3d/robot-ai.png"
          alt=""
          aria-hidden="true"
          className="bento-3d-shadow h-16 w-14 select-none object-contain"
        />
      </div>

      <div className="my-auto space-y-4 py-6">
        {previewUrl ? (
          <div className="overflow-hidden rounded-3xl border border-hairline bg-surface p-2 shadow-soft">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Foto piring yang sedang dianalisis"
              className="aspect-video w-full rounded-2xl object-cover"
            />
          </div>
        ) : null}

        <div className="divide-y divide-hairline rounded-3xl border border-hairline bg-surface px-5 py-2 shadow-soft">
          {STEPS.map((label, idx) => {
            const isDone = idx < activeIndex;
            const isCurrent = idx === activeIndex;

            return (
              <div key={label} className="flex items-center gap-3.5 py-3.5">
                <div
                  className={[
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[12px] font-extrabold tabular-nums",
                    isDone
                      ? "bg-bento-lavender text-[#111111]"
                      : isCurrent
                        ? "bg-bento-yellow text-[#111111]"
                        : "bg-subtle text-ink-secondary",
                  ].join(" ")}
                >
                  {isDone ? (
                    <Check className="h-4 w-4" strokeWidth={2.5} />
                  ) : isCurrent ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={2.2}
                    />
                  ) : (
                    idx + 1
                  )}
                </div>
                <span
                  className={[
                    "text-[14px]",
                    isCurrent || isDone
                      ? "font-bold text-ink"
                      : "font-medium text-ink-secondary",
                  ].join(" ")}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <p className="pb-2 text-center text-[12px] font-medium text-ink-secondary">
        Kalkulasi deterministik tanpa estimasi kalori AI
      </p>
    </div>
  );
}
