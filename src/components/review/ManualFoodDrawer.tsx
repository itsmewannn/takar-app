"use client";

import * as React from "react";
import {
  Drumstick,
  Flame,
  Leaf,
  Plus,
  Salad,
  Search,
  Wheat,
  X,
} from "lucide-react";
import { DEFAULT_TKPI_FOODS } from "@/lib/mock-fallback";
import { COOKING_MODIFIERS } from "@/lib/nutrition-engine";
import { searchTkpiFoods } from "@/lib/tkpi-matcher";
import type {
  CookingMethod,
  FoodCategory,
  TkpiFood,
} from "@/types/nutrition.types";

const CATEGORY_TABS: Array<{
  key: FoodCategory | "semua";
  label: string;
  activeClass: string;
  inactiveClass: string;
}> = [
  {
    key: "semua",
    label: "Semua",
    activeClass:
      "border-[#B8A4FF] bg-[#B8A4FF] font-extrabold text-[#111111] shadow-[0_6px_16px_rgba(184,164,255,0.3)]",
    inactiveClass:
      "border-[#B8A4FF] bg-transparent font-bold text-[#6D4AFF] hover:bg-[#B8A4FF]/15 dark:text-[#B8A4FF]",
  },
  {
    key: "protein_hewani",
    label: "Hewani",
    activeClass:
      "border-[#FF85B3] bg-[#FF85B3] font-extrabold text-[#111111] shadow-[0_6px_16px_rgba(255,133,179,0.3)]",
    inactiveClass:
      "border-[#FF85B3] bg-transparent font-bold text-[#D6336C] hover:bg-[#FF85B3]/15 dark:text-[#FF85B3]",
  },
  {
    key: "protein_nabati",
    label: "Nabati",
    activeClass:
      "border-[#6EE7B7] bg-[#6EE7B7] font-extrabold text-[#111111] shadow-[0_6px_16px_rgba(110,231,183,0.3)]",
    inactiveClass:
      "border-[#6EE7B7] bg-transparent font-bold text-[#0F766E] hover:bg-[#6EE7B7]/15 dark:text-[#6EE7B7]",
  },
  {
    key: "karbo",
    label: "Karbo",
    activeClass:
      "border-[#93C5FD] bg-[#93C5FD] font-extrabold text-[#111111] shadow-[0_6px_16px_rgba(147,197,253,0.3)]",
    inactiveClass:
      "border-[#93C5FD] bg-transparent font-bold text-[#2563EB] hover:bg-[#93C5FD]/15 dark:text-[#93C5FD]",
  },
  {
    key: "sayur",
    label: "Sayur",
    activeClass:
      "border-[#FFC145] bg-[#FFC145] font-extrabold text-[#111111] shadow-[0_6px_16px_rgba(255,193,69,0.3)]",
    inactiveClass:
      "border-[#FFC145] bg-transparent font-bold text-[#B45309] hover:bg-[#FFC145]/15 dark:text-[#FFC145]",
  },
  {
    key: "sambal_pelengkap",
    label: "Pelengkap",
    activeClass:
      "border-[#B8A4FF] bg-[#B8A4FF] font-extrabold text-[#111111] shadow-[0_6px_16px_rgba(184,164,255,0.3)]",
    inactiveClass:
      "border-[#3C3654] bg-transparent font-semibold text-ink-secondary hover:border-[#B8A4FF] hover:text-ink dark:text-[#9CA3AF]",
  },
];

const PROTEIN_ACCENT_CYCLE = [
  "text-[#E11D74] dark:text-[#FF85B3]",
  "text-[#2563EB] dark:text-[#93C5FD]",
  "text-[#6D4AFF] dark:text-[#B8A4FF]",
];

function inferDefaultCookingMethod(food: TkpiFood): CookingMethod {
  const lower = `${food?.name ?? ""} ${(food?.aliases ?? []).join(" ")}`.toLowerCase();
  if (lower.includes("orek") || lower.includes("kecap")) return "kecap_manis";
  if (lower.includes("balado")) return "balado";
  if (lower.includes("lodeh")) return "santan";
  if (food.category === "karbo" && food.id.startsWith("nasi"))
    return "kukus_rebus";
  if (food.category === "sayur") return "tumis";
  if (food.id === "perkedel-kentang" || food.id === "bakwan-sayur")
    return "goreng";
  return "kukus_rebus";
}

function FoodCategoryDot({ category }: { category: FoodCategory }) {
  switch (category) {
    case "protein_hewani":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFD0E3] text-[#9D174D]">
          <Drumstick className="h-[18px] w-[18px]" strokeWidth={2} />
        </div>
      );
    case "protein_nabati":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#C4F7E2] text-[#0F5132]">
          <Leaf className="h-[18px] w-[18px]" strokeWidth={2} />
        </div>
      );
    case "karbo":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FCE596] text-[#B45309]">
          <Wheat className="h-[18px] w-[18px]" strokeWidth={2} />
        </div>
      );
    case "sayur":
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#D4E7FF] text-[#1E40AF]">
          <Salad className="h-[18px] w-[18px]" strokeWidth={2} />
        </div>
      );
    default:
      return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E6DDFF] text-[#4C1D95]">
          <Flame className="h-[18px] w-[18px]" strokeWidth={2} />
        </div>
      );
  }
}

export interface ManualFoodDrawerProps {
  open: boolean;
  onClose: () => void;
  onAddFood: (food: TkpiFood, cookingMethod: CookingMethod) => void;
}

export function ManualFoodDrawer({
  open,
  onClose,
  onAddFood,
}: ManualFoodDrawerProps) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<FoodCategory | "semua">(
    "semua"
  );
  const [catalog, setCatalog] = React.useState<TkpiFood[]>(DEFAULT_TKPI_FOODS);
  const [selectedMethod, setSelectedMethod] =
    React.useState<CookingMethod | "auto">("auto");

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/foods")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { foods?: TkpiFood[] } | null) => {
        if (active && data?.foods && data.foods.length > 0) {
          setCatalog(data.foods);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open]);

  const filteredFoods = React.useMemo(
    () => searchTkpiFoods(query, category, catalog),
    [query, category, catalog]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tambah lauk manual dari database TKPI"
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[86dvh] w-full max-w-[430px] flex-col rounded-t-[32px] border-t border-hairline bg-surface shadow-sheet dark:border-[#28233F] dark:bg-[#120F1D]">
        {/* Drag Handle + Header */}
        <div className="px-5 pt-3">
          <div
            aria-hidden="true"
            className="mx-auto mb-3.5 h-1.5 w-11 rounded-full bg-slate-300 dark:bg-[#2E2946]"
          />
          <div className="flex items-center justify-between pb-3">
            <div>
              <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">
                Tambah Lauk TKPI
              </h2>
              <p className="mt-0.5 text-[12.5px] font-medium text-ink-secondary">
                Pilih makanan lokal untuk dihitung deterministik
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pencarian lauk"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-subtle text-ink-secondary transition-colors hover:text-ink dark:bg-[#221E35] dark:text-[#A7A0C4] dark:hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Search + Cooking Method + Pastel Category Filter Pills */}
        <div className="space-y-3.5 border-b border-hairline px-5 pb-4 dark:border-[#221D36]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
              strokeWidth={2}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari dada ayam, tempe orek, tongkol..."
              className="h-11 w-full rounded-2xl border border-hairline bg-canvas pl-11 pr-4 text-[13.5px] font-medium text-ink placeholder:text-ink-secondary focus:border-[#B8A4FF] focus:outline-none dark:border-[#241F3B] dark:bg-[#090710]"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-ink-secondary">
              Cara masak awal
            </span>
            <select
              value={selectedMethod}
              onChange={(e) =>
                setSelectedMethod(e.target.value as CookingMethod | "auto")
              }
              className="h-9 rounded-full border border-hairline bg-subtle px-3.5 text-[12px] font-bold text-ink focus:border-[#B8A4FF] focus:outline-none dark:border-[#2A2444] dark:bg-[#1B172E] dark:text-white"
            >
              <option value="auto">Otomatis sesuai lauk</option>
              {Object.values(COOKING_MODIFIERS).map((mod) => (
                <option key={mod.method_key} value={mod.method_key}>
                  {mod.label}
                </option>
              ))}
            </select>
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pt-0.5">
            {CATEGORY_TABS.map((tab) => {
              const isActive = category === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setCategory(tab.key)}
                  className={[
                    "inline-flex h-9 shrink-0 items-center justify-center rounded-2xl border px-3.5 text-[12.5px] transition-all duration-150 active:scale-95",
                    isActive ? tab.activeClass : tab.inactiveClass,
                  ].join(" ")}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Daftar Makanan TKPI */}
        <div className="flex-1 divide-y divide-hairline overflow-y-auto px-5 py-1.5 dark:divide-[#211C35]">
          {filteredFoods.length === 0 ? (
            <p className="py-10 text-center text-[13px] font-medium text-ink-secondary">
              Tidak ada makanan yang cocok dengan pencarian &ldquo;{query}
              &rdquo;.
            </p>
          ) : (
            filteredFoods.map((food, idx) => {
              const methodToUse =
                selectedMethod === "auto"
                  ? inferDefaultCookingMethod(food)
                  : selectedMethod;
              const proteinTone =
                PROTEIN_ACCENT_CYCLE[idx % PROTEIN_ACCENT_CYCLE.length];
              const useWarmPinkGradient = idx % 2 === 1;

              return (
                <div
                  key={food.id}
                  className="flex items-center justify-between gap-3.5 py-3.5"
                >
                  <FoodCategoryDot category={food.category} />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-extrabold tracking-[-0.01em] text-ink">
                      {food.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[11.5px] leading-relaxed tabular-nums text-ink-secondary">
                      <span className={`font-extrabold ${proteinTone}`}>
                        {food.protein_per_100g}g P
                      </span>{" "}
                      • {food.kcal_per_100g} kkal/100g • 1{" "}
                      {food.default_unit_type} ({food.grams_per_unit}g)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onAddFood(food, methodToUse);
                      onClose();
                    }}
                    className={[
                      "inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-[12.5px] font-extrabold text-[#111111] shadow-sm transition-transform duration-150 hover:scale-105 active:scale-95",
                      useWarmPinkGradient
                        ? "bg-gradient-to-r from-[#FFD15C] to-[#FF85B3]"
                        : "bg-[#B8A4FF]",
                    ].join(" ")}
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                    <span>Tambah</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
