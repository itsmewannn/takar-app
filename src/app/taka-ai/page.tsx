"use client";

import * as React from "react";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BentoInlineLoader } from "@/components/SplashScreen";
import { formatLocalDateYmd } from "@/lib/body-profile-engine";
import { roundToOneDecimal } from "@/lib/nutrition-engine";
import type {
  MealLogWithItems,
  UserProfileRow,
  UserTargetRow,
} from "@/types/database.types";
import type { CoachAdviceResponse } from "@/app/api/coach-advice/route";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  pending?: boolean;
}

const GOAL_BADGE_MAP = {
  rekomposisi: { badge: "Recomp", apiGoal: "Rekomposisi" as const },
  cutting: { badge: "Cutting", apiGoal: "Cutting" as const },
  bulking: { badge: "Bulking", apiGoal: "Bulking" as const },
};

function mealIsoToLocalYmd(isoString?: string | null): string {
  if (!isoString) return "";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatLocalDateYmd(parsed);
}

export default function TakaAiCoachPage() {
  const { user, getAuthHeaders } = useAuth();

  const [goalType, setGoalType] = React.useState<
    "rekomposisi" | "cutting" | "bulking"
  >("rekomposisi");
  const [target, setTarget] = React.useState({
    daily_kcal: 2200,
    daily_protein_g: 135,
  });
  const [consumed, setConsumed] = React.useState({
    kcal: 1640,
    protein_g: 112,
    hidden_kcal: 85,
    meal_count: 2,
  });

  const [advice, setAdvice] = React.useState<CoachAdviceResponse>({
    coach_message:
      "Tenang! Ini analisis sisa makromu & kombinasi lauk warteg paling pas tanpa minyak berlebih:",
    menus: [
      {
        title: "Ayam Bakar Dada + Sayur Bening + 1/2 Nasi",
        portion_note: "100g dada ayam + 1 mangkuk bayam + 50g nasi",
        reason:
          "Menutup penuh target protein harianmu dan menyisakan buffer kalori aman!",
        protein_g: 35.4,
        kcal: 330,
      },
      {
        title: "2 Telur Rebus + Pepes Tahu",
        portion_note: "110g telur rebus + 100g tahu kukus tanpa minyak",
        reason: "Opsi hemat tinggi protein dengan lemak jenuh rendah.",
        protein_g: 24.8,
        kcal: 265,
      },
    ],
    source: "deterministic_fallback",
  });

  const [messages, setMessages] = React.useState<ChatTurn[]>([]);
  const [inputText, setInputText] = React.useState("");
  const [loadingAdvice, setLoadingAdvice] = React.useState(false);
  const [sendingChat, setSendingChat] = React.useState(false);
  const [loggingMenuTitle, setLoggingMenuTitle] = React.useState<string | null>(
    null
  );
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  const userId = user?.id ?? "";
  const mealsCacheKey = userId ? `takar_meals_v2_${userId}` : "";
  const targetCacheKey = userId ? `takar_target_v2_${userId}` : "";
  const profileCacheKey = userId ? `takar_profile_v2_${userId}` : "";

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

    let resolvedGoal: "rekomposisi" | "cutting" | "bulking" = "rekomposisi";
    let resolvedTargetKcal = 2200;
    let resolvedTargetProt = 135;
    let resolvedConsumedKcal = 0;
    let resolvedConsumedProt = 0;
    let resolvedHiddenKcal = 0;
    let resolvedMealCount = 0;

    try {
      const cachedProfile = localStorage.getItem(profileCacheKey);
      if (cachedProfile) {
        const p = JSON.parse(cachedProfile) as Partial<UserProfileRow>;
        if (
          p?.goal_program === "cutting" ||
          p?.goal_program === "bulking" ||
          p?.goal_program === "rekomposisi"
        ) {
          resolvedGoal = p.goal_program;
        }
      }

      const cachedTarget = localStorage.getItem(targetCacheKey);
      if (cachedTarget) {
        const t = JSON.parse(cachedTarget) as Partial<UserTargetRow>;
        resolvedTargetKcal = Number(t?.daily_kcal) || 2200;
        resolvedTargetProt = Number(t?.daily_protein_g) || 135;
      }

      const cachedMeals = localStorage.getItem(mealsCacheKey);
      if (cachedMeals) {
        const list = JSON.parse(cachedMeals) as MealLogWithItems[];
        if (Array.isArray(list)) {
          const todayList = list.filter(
            (m) => mealIsoToLocalYmd(m?.logged_at) === todayYmd
          );
          resolvedMealCount = todayList.length;
          for (const m of todayList) {
            resolvedConsumedKcal += Number(m?.total_kcal) || 0;
            resolvedConsumedProt += Number(m?.total_protein_g) || 0;
            for (const it of m?.meal_items ?? []) {
              resolvedHiddenKcal += Number(it?.hidden_kcal) || 0;
            }
          }
        }
      }
    } catch {
      // Abaikan error storage
    }

    setGoalType(resolvedGoal);
    setTarget({
      daily_kcal: resolvedTargetKcal,
      daily_protein_g: resolvedTargetProt,
    });
    setConsumed({
      kcal: Math.round(resolvedConsumedKcal),
      protein_g: roundToOneDecimal(resolvedConsumedProt),
      hidden_kcal: Math.round(resolvedHiddenKcal),
      meal_count: resolvedMealCount,
    });

    const remKcal = Math.max(
      0,
      Math.round(resolvedTargetKcal - resolvedConsumedKcal)
    );
    const remProt = Math.max(
      0,
      roundToOneDecimal(resolvedTargetProt - resolvedConsumedProt)
    );

    setMessages([
      {
        id: "initial-user",
        role: "user",
        text: `Sisa ruang hari ini ${remKcal.toLocaleString("id-ID")} kkal & kurang ${remProt}g protein. Enaknya makan apa di warteg dekat kos?`,
      },
      {
        id: "initial-ai",
        role: "assistant",
        text: `Tenang ${user?.name ?? "Sobat"}! Ini analisis sisa makromu & kombinasi lauk warteg paling pas tanpa minyak berlebih:`,
      },
    ]);

    let active = true;
    setLoadingAdvice(true);

    fetch("/api/coach-advice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goal: GOAL_BADGE_MAP[resolvedGoal]?.apiGoal ?? "Rekomposisi",
        consumedKcal: Math.round(resolvedConsumedKcal),
        targetKcal: resolvedTargetKcal,
        consumedProteinG: roundToOneDecimal(resolvedConsumedProt),
        targetProteinG: resolvedTargetProt,
        hiddenKcal: Math.round(resolvedHiddenKcal),
        mealCount: resolvedMealCount,
        timeOfDay: "Malam ini",
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CoachAdviceResponse | null) => {
        if (!active || !data?.coach_message) return;
        if (Array.isArray(data.menus) && data.menus.length > 0) {
          setAdvice(data);
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === "initial-ai" ? { ...m, text: data.coach_message } : m
          )
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingAdvice(false);
      });

    return () => {
      active = false;
    };
  }, [userId, user?.name, mealsCacheKey, targetCacheKey, profileCacheKey]);

  const buildDeterministicReply = React.useCallback(
    (prompt: string): string => {
      const lower = prompt.toLowerCase();
      const remKcal = Math.max(
        0,
        (Number(target?.daily_kcal) || 2200) - (Number(consumed?.kcal) || 0)
      );
      const remProt = Math.max(
        0,
        roundToOneDecimal(
          (Number(target?.daily_protein_g) || 135) -
            (Number(consumed?.protein_g) || 0)
        )
      );

      if (lower.includes("minyak") || lower.includes("goreng")) {
        return `Hari ini total estimasi kalori minyak/bumbu tersembunyi di catatanmu ${Number(consumed?.hidden_kcal) || 0} kkal. Tips hemat kalori: ganti lauk goreng tepung (+135 kkal/100g) ke bakar/panggang (+18 kkal/100g) atau kukus/rebus (+0 kkal)!`;
      }
      if (lower.includes("sarapan")) {
        return `Untuk sarapan besok (target ${GOAL_BADGE_MAP[goalType]?.apiGoal ?? "Rekomposisi"}), paket ideal dari TKPI: 2 Butir Telur Rebus (171 kkal, 13.9g P) + 1 Centong Nasi Putih (130 kkal) + 1 Potong Tempe Panggang (105 kkal, 10.4g P) = 406 kkal & 26.7g protein!`;
      }
      return `Berdasarkan target harianmu (${(Number(target?.daily_kcal) || 2200).toLocaleString("id-ID")} kkal & ${Number(target?.daily_protein_g) || 135}g protein), kamu masih punya ruang ${remKcal.toLocaleString("id-ID")} kkal dan butuh ${remProt}g protein. Paket rekomendasi #1 di bawah langsung dihitung deterministik dari tabel TKPI tanpa mengarang angka!`;
    },
    [target, consumed, goalType]
  );

  const handleSendMessage = async (customPrompt?: string) => {
    const text = (customPrompt ?? inputText).trim();
    if (!text || sendingChat) return;

    const now = Date.now();
    const aiTurnId = `a-${now + 1}`;
    const userTurn: ChatTurn = {
      id: `u-${now}`,
      role: "user",
      text,
    };
    const fallbackReply = buildDeterministicReply(text);
    const aiTurn: ChatTurn = {
      id: aiTurnId,
      role: "assistant",
      text: fallbackReply,
      pending: true,
    };

    setMessages((prev) => [...prev.slice(-6), userTurn, aiTurn]);
    if (!customPrompt) setInputText("");
    setSendingChat(true);

    window.requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    try {
      const res = await fetch("/api/coach-advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: GOAL_BADGE_MAP[goalType]?.apiGoal ?? "Rekomposisi",
          consumedKcal: Math.max(0, Math.round(Number(consumed?.kcal) || 0)),
          targetKcal: Math.max(800, Number(target?.daily_kcal) || 2200),
          consumedProteinG: Math.max(0, roundToOneDecimal(Number(consumed?.protein_g) || 0)),
          targetProteinG: Math.max(30, Number(target?.daily_protein_g) || 135),
          hiddenKcal: Math.max(0, Math.round(Number(consumed?.hidden_kcal) || 0)),
          mealCount: Math.max(0, Number(consumed?.meal_count) || 0),
          timeOfDay: "Hari ini",
          userQuestion: text,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as CoachAdviceResponse;
        if (Array.isArray(data?.menus) && data.menus.length > 0) {
          setAdvice(data);
        }
        const replyText = data?.coach_message || fallbackReply;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiTurnId ? { ...m, text: replyText, pending: false } : m
          )
        );
      } else {
        setMessages((prev) =>
          prev.map((m) => (m.id === aiTurnId ? { ...m, pending: false } : m))
        );
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === aiTurnId ? { ...m, pending: false } : m))
      );
    } finally {
      setSendingChat(false);
    }
  };

  const handleLogRecommendedPackage = async (menu: {
    title: string;
    kcal: number;
    protein_g: number;
  }) => {
    if (loggingMenuTitle) return;
    const safeTitle = menu?.title ?? "Paket Rekomendasi TAKA";
    const safeKcal = Math.max(0, Math.round(Number(menu?.kcal) || 0));
    const safeProt = Math.max(0, roundToOneDecimal(Number(menu?.protein_g) || 0));

    setLoggingMenuTitle(safeTitle);

    const remainingEnergy = Math.max(0, safeKcal - safeProt * 4);
    const carbsG = roundToOneDecimal((remainingEnergy * 0.65) / 4);
    const fatG = roundToOneDecimal((remainingEnergy * 0.35) / 9);

    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          meal_type: "makan_malam",
          image_url: null,
          reference_calibrated: false,
          total_kcal: safeKcal,
          total_protein_g: safeProt,
          total_carbs_g: carbsG,
          total_fat_g: fatG,
          items: [
            {
              tkpi_food_id: "taka-rec-package",
              display_name: safeTitle,
              cooking_method: "panggang",
              grams: 250,
              kcal: safeKcal,
              protein_g: safeProt,
              carbs_g: carbsG,
              fat_g: fatG,
              hidden_kcal: 18,
            },
          ],
        }),
      });

      if (!res.ok) {
        showToast("Gagal mencatat paket menu. Coba lagi sebentar.");
        return;
      }

      const data = (await res.json()) as { meal?: MealLogWithItems };
      if (data?.meal && mealsCacheKey) {
        try {
          const raw = localStorage.getItem(mealsCacheKey);
          const prev = raw ? (JSON.parse(raw) as MealLogWithItems[]) : [];
          const safePrev = Array.isArray(prev) ? prev : [];
          localStorage.setItem(
            mealsCacheKey,
            JSON.stringify([data.meal, ...safePrev])
          );
        } catch {
          // Abaikan error storage
        }
      }
      setConsumed((prev) => ({
        ...prev,
        kcal: prev.kcal + safeKcal,
        protein_g: roundToOneDecimal(prev.protein_g + safeProt),
      }));
      showToast(`Paket "${safeTitle}" tercatat ke Log Makan!`);
    } catch {
      showToast("Koneksi terganggu saat menyimpan paket menu.");
    } finally {
      setLoggingMenuTitle(null);
    }
  };

  if (!user) {
    return <BentoInlineLoader message="Menyiapkan TAKA AI Coach..." />;
  }

  const menus = Array.isArray(advice?.menus) ? advice.menus : [];
  const primaryRec = menus[0];
  const budgetRec = menus[1] ?? menus[0];
  const lastAssistantId =
    [...messages].reverse().find((m) => m.role === "assistant")?.id ?? "";

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-32 transition-colors duration-200">
      {toastMsg && (
        <div className="fixed inset-x-0 top-4 z-50 mx-auto flex max-w-[380px] items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-4 py-2.5 text-[12px] font-bold text-white shadow-float dark:bg-white dark:text-[#111111]">
            <Check
              className="h-4 w-4 text-bento-mint dark:text-[#111111]"
              strokeWidth={2.5}
            />
            <span>{toastMsg}</span>
          </div>
        </div>
      )}

      {/* ====================================================================
          1. HEADER TAKA AI COACH + AVATAR ROBOT 3D + BADGE GOAL
          ==================================================================== */}
      <header className="flex items-center justify-between px-5 pb-3 pt-[max(1.4rem,calc(env(safe-area-inset-top)+0.65rem))]">
        <div className="flex items-center gap-3">
          <div className="relative flex h-[46px] w-[46px] shrink-0 items-center justify-center overflow-visible rounded-full bg-[#EFE9FF] dark:bg-[#231F38]">
            <img
              src="/assets/3d/robot-ai.png"
              alt="Maskot TAKA AI"
              className="bento-3d-shadow pointer-events-none absolute -top-2.5 h-[60px] w-[47px] select-none object-contain"
            />
          </div>

          <div>
            <h1 className="text-[18px] font-extrabold tracking-[-0.03em] text-ink">
              TAKA AI Coach
            </h1>
            <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#0F766E] dark:text-bento-mint">
              <span className="h-2 w-2 rounded-full bg-bento-mint" />
              <span>Online • TKPI Deterministic</span>
            </p>
          </div>
        </div>

        <span className="rounded-full bg-bento-lavender px-3 py-1 text-[11.5px] font-extrabold text-[#111111]">
          {GOAL_BADGE_MAP[goalType]?.badge ?? "Recomp"}
        </span>
      </header>

      <main className="space-y-3.5 px-5 pt-2">
        {/* ==================================================================
            2. MULTI-TURN CHAT BUBBLES (User Hitam + AI Surface dgn Robot 3D)
            ================================================================== */}
        <div className="space-y-3" aria-live="polite">
          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[84%] rounded-[22px] rounded-br-md bg-[#111111] px-4 py-3 text-[12.5px] font-medium leading-relaxed text-white shadow-soft dark:bg-[#1E1E2B]">
                    {msg.text}
                  </div>
                </div>
              );
            }

            const isLatestAi = msg.id === lastAssistantId;
            return (
              <div
                key={msg.id}
                className={[
                  "relative overflow-visible rounded-[22px] rounded-tl-md border border-hairline bg-surface py-3.5 pl-4 text-[12.5px] font-medium leading-relaxed text-ink shadow-soft",
                  isLatestAi ? "pr-[74px]" : "pr-4",
                ].join(" ")}
              >
                {loadingAdvice && msg.id === "initial-ai" ? (
                  <span className="inline-flex items-center gap-2 text-ink-secondary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Menganalisis sisa target nutrisi TKPI...</span>
                  </span>
                ) : (
                  <span>{msg.text}</span>
                )}

                {msg.pending && (
                  <span className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Menyinkronkan saran TAKA...</span>
                  </span>
                )}

                {isLatestAi && (
                  <img
                    src="/assets/3d/robot-ai.png"
                    alt=""
                    aria-hidden="true"
                    className="bento-3d-shadow pointer-events-none absolute -right-2 -top-3 z-20 h-[86px] w-[68px] select-none object-contain"
                  />
                )}
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        {/* ==================================================================
            3. BENTO REKOMENDASI #1 (MINT #6EE7B7) + CTA CATAT PAKET MENU
            ================================================================== */}
        {primaryRec && (
          <section className="rounded-[28px] bg-bento-mint p-4 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-[1.01]">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-white/70 px-3 py-1 text-[10.5px] font-extrabold text-[#111111]">
                Rekomendasi #1
              </span>
              <span className="text-[12px] font-extrabold tabular-nums text-[#111111]">
                +{primaryRec?.protein_g ?? 0}g P • {primaryRec?.kcal ?? 0} kkal
              </span>
            </div>

            <h2 className="mt-2.5 text-[15.5px] font-extrabold leading-snug tracking-[-0.02em] text-[#111111]">
              {primaryRec?.title}
            </h2>

            <p className="mt-1.5 text-[12px] font-semibold leading-relaxed text-[#0F3D29]">
              {primaryRec?.reason}
            </p>

            <button
              type="button"
              disabled={loggingMenuTitle === primaryRec?.title}
              onClick={() => void handleLogRecommendedPackage(primaryRec)}
              className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-[12.5px] font-extrabold text-white transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-65"
            >
              {loggingMenuTitle === primaryRec?.title ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mencatat Paket...</span>
                </>
              ) : (
                <span>+ Catat Paket Menu Ini</span>
              )}
            </button>
          </section>
        )}

        {/* ==================================================================
            4. BENTO OPSI HEMAT (WARM YELLOW #FFC145)
            ================================================================== */}
        {budgetRec && (
          <button
            type="button"
            disabled={loggingMenuTitle === budgetRec?.title}
            onClick={() => void handleLogRecommendedPackage(budgetRec)}
            className="block w-full rounded-[22px] bg-bento-yellow px-4 py-3.5 text-left text-[#111111] shadow-soft transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99]"
          >
            <p className="text-[13px] font-extrabold tracking-[-0.01em] text-[#111111]">
              Opsi Hemat: {budgetRec?.title}
            </p>
            <p className="mt-0.5 text-[11.5px] font-semibold tabular-nums text-[#111111]/80">
              {budgetRec?.kcal ?? 0} kkal • +{budgetRec?.protein_g ?? 0}g
              Protein • Rendah Lemak
            </p>
          </button>
        )}

        {/* ==================================================================
            5. QUICK PROMPT CHIPS (SOFT PINK & SKY BLUE)
            ================================================================== */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pt-0.5">
          <button
            type="button"
            onClick={() => void handleSendMessage("Cek kalori minyak hari ini")}
            className="shrink-0 rounded-full bg-bento-pink px-3.5 py-1.5 text-[11.5px] font-bold text-[#111111] transition-transform hover:scale-105 active:scale-95"
          >
            Cek kalori minyak
          </button>
          <button
            type="button"
            onClick={() =>
              void handleSendMessage("Ide sarapan besok tinggi protein")
            }
            className="shrink-0 rounded-full bg-bento-blue px-3.5 py-1.5 text-[11.5px] font-bold text-[#111111] transition-transform hover:scale-105 active:scale-95"
          >
            Ide sarapan besok
          </button>
        </div>

        {/* ==================================================================
            6. PILL CHAT INPUT BAR + TOMBOL KIRIM BULAT HITAM
            ================================================================== */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendMessage();
          }}
          className="flex h-[50px] items-center gap-2 rounded-full border border-hairline bg-surface pl-4 pr-1.5 shadow-soft"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Tanya TAKA soal nutrisi makananmu..."
            aria-label="Ketik pertanyaan nutrisi ke TAKA AI"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] font-medium text-ink placeholder:text-ink-secondary focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingChat}
            aria-label="Kirim pesan ke TAKA AI"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111111] text-white transition-transform hover:scale-105 active:scale-95 disabled:opacity-60 dark:bg-white dark:text-[#111111]"
          >
            {sendingChat ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" strokeWidth={2.3} />
            )}
          </button>
        </form>
      </main>
    </div>
  );
}
