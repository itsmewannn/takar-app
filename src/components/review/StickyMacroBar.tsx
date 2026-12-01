import { Flame } from "lucide-react";
import type { MacroBreakdown } from "@/types/nutrition.types";

export interface StickyMacroBarProps {
  summary: MacroBreakdown & { hidden_kcal: number };
  itemCount: number;
}

export function StickyMacroBar({ summary, itemCount }: StickyMacroBarProps) {
  return (
    <div className="sticky top-0 z-20 bg-canvas/95 px-5 py-3 backdrop-blur-sm">
      <div className="relative overflow-hidden rounded-[28px] bg-bento-lavender p-4 text-[#111111] shadow-bento">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -left-8 h-28 w-28 rounded-full bg-white/20"
        />

        <div className="relative z-10 grid grid-cols-4 gap-2 text-center">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#111111]/70">
              Protein
            </p>
            <p className="mt-0.5 font-mono text-[17px] font-extrabold tabular-nums text-[#111111]">
              {summary.protein_g.toFixed(1)}g
            </p>
          </div>

          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#111111]/70">
              Kalori
            </p>
            <p className="mt-0.5 font-mono text-[17px] font-extrabold tabular-nums text-[#111111]">
              {summary.kcal.toLocaleString("id-ID")}
            </p>
          </div>

          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#111111]/70">
              Karbo
            </p>
            <p className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[#111111]/90">
              {summary.carbs_g.toFixed(1)}g
            </p>
          </div>

          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#111111]/70">
              Lemak
            </p>
            <p className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[#111111]/90">
              {summary.fat_g.toFixed(1)}g
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-3 flex items-center justify-between border-t border-[#111111]/15 pt-2.5 text-[11px] text-[#111111]/85">
          <span className="font-bold">{itemCount} lauk di piring</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/65 px-2.5 py-0.5 font-mono font-extrabold tabular-nums text-[#111111]">
            <Flame className="h-3.5 w-3.5 text-[#D946EF]" strokeWidth={2} />
            <span>
              Minyak/Bumbu +{summary.hidden_kcal.toLocaleString("id-ID")} kkal
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
