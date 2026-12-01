import { CheckCircle2, Sparkles } from "lucide-react";
import { buildProteinGapAdvice } from "@/lib/protein-advisor";

export interface ProteinGapStripProps {
  consumedProteinG: number;
  targetProteinG: number;
}

export function ProteinGapStrip({
  consumedProteinG,
  targetProteinG,
}: ProteinGapStripProps) {
  const advice = buildProteinGapAdvice({
    consumedProteinG,
    targetProteinG,
  });

  return (
    <section className="flex items-start gap-3.5 rounded-3xl border border-hairline bg-surface p-4 shadow-soft transition-transform duration-200 hover:scale-102">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-bento-lavender text-[#111111]">
        {advice.is_met ? (
          <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
        ) : (
          <Sparkles className="h-5 w-5" strokeWidth={2} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-secondary">
          Saran Protein Lokal
        </p>
        <p className="mt-0.5 text-[13px] font-medium leading-relaxed text-ink">
          {advice.headline}
        </p>
      </div>
    </section>
  );
}
