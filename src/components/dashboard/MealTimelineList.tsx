"use client";

import Link from "next/link";
import { Drumstick, Flame, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import type { MealLogWithItems } from "@/types/database.types";
import type { MealType } from "@/types/nutrition.types";

const MEAL_TYPE_LABELS: Record<MealType, string> = {
  sarapan: "Sarapan",
  makan_siang: "Makan Siang",
  makan_malam: "Makan Malam",
  camilan: "Camilan",
};

const BENTO_DOT_STYLES = [
  "bg-bento-lavender text-[#111111]",
  "bg-bento-yellow text-[#111111]",
  "bg-bento-blue text-[#111111]",
  "bg-bento-pink text-[#111111]",
];

function formatTimeId(isoString?: string | null): string {
  if (!isoString) return "--.--";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "--.--";
  return d.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function isHighOilMeal(meal?: MealLogWithItems | null): boolean {
  const items = Array.isArray(meal?.meal_items) ? meal.meal_items : [];
  const totalHiddenKcal = items.reduce(
    (sum, item) => sum + Number(item?.hidden_kcal || 0),
    0
  );
  return totalHiddenKcal >= 90;
}

export interface MealTimelineListProps {
  meals: MealLogWithItems[];
  onDeleteMeal?: (id: string) => void;
}

export function MealTimelineList({
  meals,
  onDeleteMeal,
}: MealTimelineListProps) {
  if (meals.length === 0) {
    return (
      <EmptyState
        title="Belum ada makanan tercatat"
        description="Yuk foto sepiring makananmu atau cari lauk dari tabel TKPI."
        action={
          <Link
            href="/scan"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#111111] px-4 text-[13px] font-bold text-white transition-transform hover:scale-102 dark:bg-[#FFFFFF] dark:text-[#111111]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>Mulai Scan Makanan</span>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-2.5">
      {(meals ?? []).map((meal, index) => {
        const itemsList = Array.isArray(meal?.meal_items) ? meal.meal_items : [];
        const itemNames = itemsList
          .map((i) => i?.display_name)
          .filter((n): n is string => Boolean(n));
        const summaryLine =
          itemNames.length > 0
            ? itemNames.slice(0, 3).join(", ") +
              (itemNames.length > 3 ? ` +${itemNames.length - 3} lainnya` : "")
            : "Catatan makan";

        const highOil = isHighOilMeal(meal);
        const hiddenSum = itemsList.reduce(
          (acc, i) => acc + Number(i?.hidden_kcal || 0),
          0
        );
        const badgeStyle =
          BENTO_DOT_STYLES[index % BENTO_DOT_STYLES.length] ??
          BENTO_DOT_STYLES[0];

        return (
          <article
            key={meal.id}
            className="flex items-center gap-3.5 rounded-3xl border border-hairline bg-surface p-3.5 shadow-soft transition-transform duration-200 hover:scale-102"
          >
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${badgeStyle}`}
            >
              {highOil ? (
                <Flame className="h-5 w-5" strokeWidth={2} />
              ) : (
                <Drumstick className="h-5 w-5" strokeWidth={2} />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[14.5px] font-bold leading-snug text-ink">
                {summaryLine}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-ink-secondary">
                <span className="font-mono tabular-nums">
                  {formatTimeId(meal.logged_at)}
                </span>
                <span>•</span>
                <span>
                  {MEAL_TYPE_LABELS[meal.meal_type] ?? "Makan Harian"}
                </span>
                {hiddenSum > 0 ? (
                  <>
                    <span>•</span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-terracotta">
                      +{hiddenSum} minyak
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            <div className="shrink-0 text-right font-mono tabular-nums">
              <span className="inline-block rounded-full bg-bento-lavender/35 px-2.5 py-0.5 text-[12.5px] font-extrabold text-ink dark:bg-bento-lavender dark:text-[#111111]">
                +{Math.round(Number(meal?.total_protein_g || 0))}g P
              </span>
              <p className="mt-1 text-[11.5px] font-semibold text-ink-secondary">
                {Math.round(Number(meal?.total_kcal || 0)).toLocaleString("id-ID")}{" "}
                kkal
              </p>
            </div>

            {onDeleteMeal ? (
              <button
                type="button"
                aria-label="Hapus catatan makan"
                onClick={() => onDeleteMeal(meal.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-subtle hover:text-terracotta"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.8} />
              </button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
