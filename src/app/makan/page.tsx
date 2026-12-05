"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Check, Loader2, Plus, Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BentoInlineLoader } from "@/components/SplashScreen";
import {
  REVIEW_SESSION_STORAGE_KEY,
  type StoredReviewSession,
} from "@/hooks/useMealCalculator";
import { formatLocalDateYmd } from "@/lib/body-profile-engine";
import { DEFAULT_TKPI_FOODS } from "@/lib/mock-fallback";
import {
  buildCalculatedItem,
  COOKING_MODIFIERS,
  roundToOneDecimal,
} from "@/lib/nutrition-engine";
import type { MealLogWithItems, UserTargetRow } from "@/types/database.types";
import type { CookingMethod, MealType, TkpiFood } from "@/types/nutrition.types";

type FilterTabKey = "sarapan" | "makan_siang" | "makan_malam" | "custom";

const FILTER_TABS: Array<{
  key: FilterTabKey;
  label: string;
  mealType?: MealType;
}> = [
  { key: "sarapan", label: "Sarapan", mealType: "sarapan" },
  { key: "makan_siang", label: "Makan Siang", mealType: "makan_siang" },
  { key: "makan_malam", label: "Makan Malam", mealType: "makan_malam" },
  { key: "custom", label: "Custom Menu" },
];

const BADGE_PALETTE = [
  "bg-bento-mint",
  "bg-bento-yellow",
  "bg-bento-blue",
  "bg-bento-pink",
] as const;

function defaultMethodForFood(food: TkpiFood): CookingMethod {
  const lower = food.name.toLowerCase();
  if (lower.includes("bakar") || lower.includes("panggang")) return "panggang";
  if (lower.includes("goreng")) return "goreng";
  if (lower.includes("orek") || lower.includes("kecap") || lower.includes("bacem"))
    return "kecap_manis";
  if (lower.includes("tumis")) return "tumis";
  if (lower.includes("balado")) return "balado";
  if (lower.includes("santan") || lower.includes("gulai") || lower.includes("rendang"))
    return "santan";
  return "kukus_rebus";
}

function mealIsoToLocalYmd(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatLocalDateYmd(parsed);
}

export default function FoodCatalogPage() {
  const router = useRouter();
  const { user, getAuthHeaders } = useAuth();
  const customCardRef = React.useRef<HTMLDivElement | null>(null);
  const customNameInputRef = React.useRef<HTMLInputElement | null>(null);

  const [foods, setFoods] = React.useState<TkpiFood[]>(DEFAULT_TKPI_FOODS);
  const [query, setQuery] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<FilterTabKey>("sarapan");
  const [activeMealType, setActiveMealType] = React.useState<MealType>("sarapan");

  const [targetKcal, setTargetKcal] = React.useState(2200);
  const [todayConsumedKcal, setTodayConsumedKcal] = React.useState(0);
  const [loggingId, setLoggingId] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Form Custom Menu
  const [customName, setCustomName] = React.useState("");
  const [customKcal, setCustomKcal] = React.useState("");
  const [customProtein, setCustomProtein] = React.useState("");
  const [savingCustom, setSavingCustom] = React.useState(false);

  const userId = user?.id ?? "";
  const mealsCacheKey = userId ? `takar_meals_v2_${userId}` : "";
  const targetCacheKey = userId ? `takar_target_v2_${userId}` : "";

  const showToast = React.useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const fetchedForUserRef = React.useRef<string>("");

  React.useEffect(() => {
    if (!userId || fetchedForUserRef.current === userId) return;
    fetchedForUserRef.current = userId;
    const todayYmd = formatLocalDateYmd(new Date());

    try {
      const cachedTarget = localStorage.getItem(targetCacheKey);
      if (cachedTarget) {
        const parsed = JSON.parse(cachedTarget) as UserTargetRow;
        if (parsed.daily_kcal) setTargetKcal(Number(parsed.daily_kcal));
      }
      const cachedMeals = localStorage.getItem(mealsCacheKey);
      if (cachedMeals) {
        const list = JSON.parse(cachedMeals) as MealLogWithItems[];
        const sum = list
          .filter((m) => mealIsoToLocalYmd(m.logged_at) === todayYmd)
          .reduce((acc, m) => acc + Number(m.total_kcal || 0), 0);
        setTodayConsumedKcal(Math.round(sum));
      }
    } catch {
      // Abaikan error storage
    }

    let active = true;
    const headers = getAuthHeaders();

    Promise.all([
      fetch("/api/foods").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/targets", { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/meals", { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(
        ([foodsRes, targetRes, mealsRes]: [
          { foods?: TkpiFood[] } | null,
          { target?: UserTargetRow; source?: string } | null,
          { meals?: MealLogWithItems[]; source?: string } | null,
        ]) => {
          if (!active) return;
          if (foodsRes?.foods && foodsRes.foods.length > 0) {
            setFoods(foodsRes.foods);
          }
          if (targetRes?.target?.daily_kcal && targetRes.source === "supabase") {
            setTargetKcal(Number(targetRes.target.daily_kcal));
          }
          if (mealsRes?.meals && mealsRes.source === "supabase") {
            const sum = mealsRes.meals
              .filter((m) => mealIsoToLocalYmd(m.logged_at) === todayYmd)
              .reduce((acc, m) => acc + Number(m.total_kcal || 0), 0);
            setTodayConsumedKcal(Math.round(sum));
            try {
              localStorage.setItem(mealsCacheKey, JSON.stringify(mealsRes.meals));
            } catch {
              // Abaikan error storage
            }
          }
        }
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [userId, mealsCacheKey, targetCacheKey, getAuthHeaders]);

  const handleSelectTab = (tab: (typeof FILTER_TABS)[number]) => {
    setActiveTab(tab.key);
    if (tab.mealType) {
      setActiveMealType(tab.mealType);
    }
    if (tab.key === "custom") {
      customCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      window.setTimeout(() => customNameInputRef.current?.focus(), 300);
    }
  };

  const filteredFoods = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = Array.isArray(foods) ? foods : DEFAULT_TKPI_FOODS;
    if (q) {
      return base
        .filter(
          (f) =>
            (f?.name ?? "").toLowerCase().includes(q) ||
            (Array.isArray(f?.aliases) ? f.aliases : []).some((a) =>
              String(a).toLowerCase().includes(q)
            )
        )
        .slice(0, 24);
    }

    const priorityKeywords: Record<FilterTabKey, string[]> = {
      sarapan: ["dada ayam", "telur", "bubur", "lontong", "tempe", "nasi uduk", "roti", "tahu"],
      makan_siang: ["nasi putih", "dada ayam", "rendang", "ikan", "tempe", "sayur asem", "gado"],
      makan_malam: ["dada ayam", "ikan", "telur", "tahu", "bayam", "capcay", "tempe", "sop"],
      custom: ["dada ayam", "telur", "tempe"],
    };
    const keys = priorityKeywords[activeTab] ?? [];
    const sorted = [...base].sort((a, b) => {
      const aName = (a?.name ?? "").toLowerCase();
      const bName = (b?.name ?? "").toLowerCase();
      const aHit = keys.findIndex((k) => aName.includes(k));
      const bHit = keys.findIndex((k) => bName.includes(k));
      const aRank = aHit === -1 ? 99 : aHit;
      const bRank = bHit === -1 ? 99 : bHit;
      if (aRank !== bRank) return aRank - bRank;
      return Number(b?.protein_per_100g || 0) - Number(a?.protein_per_100g || 0);
    });
    return sorted.slice(0, 14);
  }, [foods, query, activeTab]);

  const appendMealToLocalCache = React.useCallback(
    (createdMeal: MealLogWithItems) => {
      if (!mealsCacheKey) return;
      try {
        const raw = localStorage.getItem(mealsCacheKey);
        const existing = raw ? (JSON.parse(raw) as MealLogWithItems[]) : [];
        const updated = [createdMeal, ...existing];
        localStorage.setItem(mealsCacheKey, JSON.stringify(updated));
      } catch {
        // Abaikan error storage
      }
    },
    [mealsCacheKey]
  );

  const handleQuickLogFood = async (food: TkpiFood) => {
    if (loggingId) return;
    setLoggingId(food.id);

    const method = defaultMethodForFood(food);
    const calc = buildCalculatedItem({
      clientId: `quick-${Date.now()}`,
      food,
      rawName: food.name,
      displayName: food.name,
      cookingMethod: method,
      portionUnitType: food.default_unit_type,
      unitQty: 1,
      confidence: 1,
      referenceObjectFound: false,
    });

    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          meal_type: activeMealType,
          image_url: null,
          reference_calibrated: false,
          total_kcal: calc.total_macro.kcal,
          total_protein_g: calc.total_macro.protein_g,
          total_carbs_g: calc.total_macro.carbs_g,
          total_fat_g: calc.total_macro.fat_g,
          items: [
            {
              tkpi_food_id: food.id,
              display_name: food.name,
              cooking_method: method,
              grams: calc.grams,
              kcal: calc.total_macro.kcal,
              protein_g: calc.total_macro.protein_g,
              carbs_g: calc.total_macro.carbs_g,
              fat_g: calc.total_macro.fat_g,
              hidden_kcal: calc.hidden_kcal,
            },
          ],
        }),
      });

      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          meal?: MealLogWithItems;
        } | null;
        if (data?.meal) appendMealToLocalCache(data.meal);
        setTodayConsumedKcal((prev) => prev + calc.total_macro.kcal);
        showToast(`+${calc.total_macro.kcal} kkal (${food.name}) tercatat!`);
      } else {
        showToast("Gagal menyimpan log makan. Silakan coba lagi.");
      }
    } catch {
      showToast("Kendala jaringan saat menyimpan log makan.");
    } finally {
      setLoggingId(null);
    }
  };

  const handleOpenDetailCalibration = (food: TkpiFood) => {
    const method = defaultMethodForFood(food);
    const calc = buildCalculatedItem({
      clientId: `catalog-${Date.now()}`,
      food,
      rawName: food.name,
      displayName: food.name,
      cookingMethod: method,
      portionUnitType: food.default_unit_type,
      unitQty: 1,
      confidence: 1,
      referenceObjectFound: false,
    });

    const draft: StoredReviewSession = {
      items: [calc],
      imageUrl: null,
      referenceCalibrated: false,
      referenceObjectType: "tidak_ada",
      source: "manual",
    };

    try {
      sessionStorage.setItem(REVIEW_SESSION_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Abaikan error storage
    }

    router.push("/scan/review");
  };

  const handleSaveCustomMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    const kcalNum = Math.round(Number(customKcal));
    const proteinNum = roundToOneDecimal(Number(customProtein));

    if (!trimmedName || !Number.isFinite(kcalNum) || kcalNum <= 0) {
      showToast("Isi nama menu dan jumlah kalori terlebih dahulu.");
      return;
    }

    const safeProtein = Number.isFinite(proteinNum) && proteinNum >= 0 ? proteinNum : 0;
    // Kalkulasi deterministik sisa energi non-protein ke karbohidrat (65%) & lemak (35%)
    const remainingEnergy = Math.max(0, kcalNum - safeProtein * 4);
    const carbsNum = roundToOneDecimal((remainingEnergy * 0.65) / 4);
    const fatNum = roundToOneDecimal((remainingEnergy * 0.35) / 9);

    setSavingCustom(true);
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          meal_type: activeMealType,
          image_url: null,
          reference_calibrated: false,
          total_kcal: kcalNum,
          total_protein_g: safeProtein,
          total_carbs_g: carbsNum,
          total_fat_g: fatNum,
          items: [
            {
              tkpi_food_id: "custom-menu",
              display_name: trimmedName,
              cooking_method: "kukus_rebus",
              grams: 100,
              kcal: kcalNum,
              protein_g: safeProtein,
              carbs_g: carbsNum,
              fat_g: fatNum,
              hidden_kcal: 0,
            },
          ],
        }),
      });

      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          meal?: MealLogWithItems;
        } | null;
        if (data?.meal) appendMealToLocalCache(data.meal);
        setTodayConsumedKcal((prev) => prev + kcalNum);
        setCustomName("");
        setCustomKcal("");
        setCustomProtein("");
        showToast(`Custom Menu "${trimmedName}" berhasil disimpan!`);
      } else {
        showToast("Gagal menyimpan Custom Menu. Periksa input kembali.");
      }
    } catch {
      showToast("Kendala jaringan saat menyimpan Custom Menu.");
    } finally {
      setSavingCustom(false);
    }
  };

  if (!user) {
    return <BentoInlineLoader message="Memuat Katalog Makanan..." />;
  }

  const remainingKcal = Math.round(targetKcal - todayConsumedKcal);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-28 transition-colors duration-200">
      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed inset-x-0 top-4 z-50 mx-auto flex max-w-[380px] items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 rounded-[10px] border border-hairline bg-ink px-4 py-2.5 text-[13px] font-medium text-canvas shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <Check className="h-4 w-4 text-[#4CC38A]" strokeWidth={1.5} />
            <span>{toastMsg}</span>
          </div>
        </div>
      )}

      {/* 1. HEADER — Quiet context bar (4px grid, no floating 3D food bowl) */}
      <header className="px-4 pb-3 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.5rem))]">
        <h1 className="text-[20px] font-medium leading-tight tracking-[-0.015em] text-ink">
          Katalog makanan
        </h1>
        <p className="mt-0.5 font-mono text-[12px] leading-4 text-[var(--color-ink-muted)] tabular-nums">
          {remainingKcal >= 0
            ? `Sisa ${remainingKcal.toLocaleString("id-ID")} kkal`
            : `Lewat ${Math.abs(remainingKcal).toLocaleString("id-ID")} kkal`}{" "}
          · tabel TKPI
        </p>
      </header>

      <main className="space-y-4 px-4 pt-1">
        {/* 2. SEARCH BAR + SCAN BUTTON */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--color-ink-muted)]"
              strokeWidth={1.5}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari menu TKPI"
              aria-label="Cari makanan di katalog TKPI"
              className="h-10 w-full rounded-[10px] border border-hairline bg-surface pl-10 pr-3.5 text-[14px] font-normal text-ink placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-soft)]"
            />
          </div>

          <Link
            href="/scan"
            aria-label="Scan foto makanan dengan kamera"
            title="Scan piring"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-hairline bg-surface text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink active:scale-[0.98]"
          >
            <Camera className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </Link>
        </div>

        {/* 3. FILTER TABS */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          {FILTER_TABS.map((tab) => {
            const isActive = activeTab === tab.key;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab)}
                className={[
                  "h-8 shrink-0 rounded-[8px] border px-3 text-[13px] transition-colors duration-150 active:scale-[0.98]",
                  isActive
                    ? "border-transparent bg-ink font-medium text-canvas"
                    : "border-hairline bg-surface font-normal text-ink-secondary hover:bg-subtle hover:text-ink",
                ].join(" ")}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 4. DAFTAR ITEM MAKANAN TKPI */}
        <section className="space-y-2" aria-label="Daftar makanan TKPI">
          {filteredFoods.slice(0, query.trim() ? 18 : 6).map((food, idx) => {
            const method = defaultMethodForFood(food);
            const calc = buildCalculatedItem({
              clientId: food.id,
              food,
              rawName: food.name,
              displayName: food.name,
              cookingMethod: method,
              portionUnitType: food.default_unit_type,
              unitQty: 1,
              confidence: 1,
              referenceObjectFound: false,
            });
            void BADGE_PALETTE[idx % BADGE_PALETTE.length];
            const methodShort =
              method === "kukus_rebus"
                ? "0 minyak"
                : method === "panggang"
                  ? `${calc.total_macro.fat_g} g lemak`
                  : COOKING_MODIFIERS[method]?.label?.split(" ")[0] ?? "Standar";
            const isLoggingThis = loggingId === food.id;

            return (
              <div
                key={food.id}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-hairline bg-surface p-3 transition-colors duration-150 hover:bg-subtle/60"
              >
                <button
                  type="button"
                  onClick={() => handleOpenDetailCalibration(food)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-[10px] bg-subtle font-mono text-[13px] font-medium tabular-nums text-ink">
                    <span>{Math.round(calc.total_macro.protein_g)}g</span>
                    <span className="text-[9px] font-normal text-[var(--color-ink-muted)]">
                      P
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">
                      {food.name} ({Math.round(food.grams_per_unit)} g)
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[12px] font-normal tabular-nums text-ink-secondary">
                      {calc.total_macro.kcal} kkal · {calc.total_macro.protein_g} g
                      protein · {methodShort}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLoggingThis}
                  onClick={() => void handleQuickLogFood(food)}
                  aria-label={`Tambahkan ${food.name} ke log makan`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-accent)] text-white transition-colors duration-150 hover:bg-[var(--color-accent-hover)] active:scale-[0.98] disabled:opacity-60"
                >
                  {isLoggingThis ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                  ) : (
                    <Plus className="h-4 w-4" strokeWidth={1.5} />
                  )}
                </button>
              </div>
            );
          })}

          {filteredFoods.length === 0 && (
            <div className="rounded-[16px] border border-hairline bg-surface p-5 text-center">
              <p className="text-[14px] font-medium text-ink">
                Menu &ldquo;{query}&rdquo; belum ada di tabel TKPI
              </p>
              <p className="mt-1 text-[13px] font-normal text-ink-secondary">
                Catat langsung melalui form menu kustom di bawah
              </p>
            </div>
          )}
        </section>

        {/* 5. FORM MENU KUSTOM (Quiet surface card, nested radius 16px / 10px) */}
        <section
          ref={customCardRef}
          className="rounded-[16px] border border-hairline bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-medium text-ink">
              Tambah menu kustom
            </h2>
            <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
              Manual
            </span>
          </div>

          <form onSubmit={(e) => void handleSaveCustomMenu(e)} className="mt-4 space-y-3">
            <input
              ref={customNameInputRef}
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Nama menu, misal Salad Ayam"
              aria-label="Nama Custom Menu"
              className="h-10 w-full rounded-[10px] border border-hairline bg-canvas px-3.5 text-[14px] font-normal text-ink placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-soft)]"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                max={5000}
                value={customKcal}
                onChange={(e) => setCustomKcal(e.target.value)}
                placeholder="Kalori (kkal)"
                aria-label="Kalori Custom Menu"
                className="h-10 w-full rounded-[10px] border border-hairline bg-canvas px-3.5 font-mono text-[13px] font-normal tabular-nums text-ink placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-soft)]"
              />
              <input
                type="number"
                min={0}
                max={400}
                step="0.1"
                value={customProtein}
                onChange={(e) => setCustomProtein(e.target.value)}
                placeholder="Protein (g)"
                aria-label="Protein Custom Menu"
                className="h-10 w-full rounded-[10px] border border-hairline bg-canvas px-3.5 font-mono text-[13px] font-normal tabular-nums text-ink placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-soft)]"
              />
            </div>

            <button
              type="submit"
              disabled={savingCustom}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[var(--color-accent-hover)] active:scale-[0.98] disabled:opacity-60"
            >
              {savingCustom ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                  <span>Menyimpan</span>
                </>
              ) : (
                <span>Simpan ke catatan makan</span>
              )}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
