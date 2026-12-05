"use client";

import * as React from "react";
import { ArrowRight, Check, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { PROFILE_UPDATED_EVENT, useAuth } from "@/components/AuthProvider";
import { BentoInlineLoader } from "@/components/SplashScreen";
import {
  buildDefaultUserProfile,
  formatLocalDateYmd,
} from "@/lib/body-profile-engine";
import {
  readDailyHydrationMl,
  readHydrationGoalMl,
} from "@/lib/hydration-storage";
import { roundToOneDecimal } from "@/lib/nutrition-engine";
import type {
  MealLogWithItems,
  UserProfileRow,
  UserTargetRow,
} from "@/types/database.types";
import type {
  TakaChatApiResponse,
  TakaRecommendedPackage,
} from "@/app/api/taka-ai/route";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
}

const GOAL_BADGE_MAP = {
  rekomposisi: { badge: "Recomp", apiGoal: "Rekomposisi" as const },
  cutting: { badge: "Cutting", apiGoal: "Cutting" as const },
  bulking: { badge: "Bulking", apiGoal: "Bulking" as const },
};

const QUICK_PROMPT_CHIPS: Array<{
  label: string;
  prompt: string;
  bgClass: string;
}> = [
  {
    label: "Rekomendasi makan malam",
    prompt:
      "Rekomendasi makan malam enak di warteg/kos yang pas sama sisa kalori & proteinku hari ini dong!",
    bgClass: "bg-bento-pink",
  },
  {
    label: "Cara kejar sisa protein",
    prompt:
      "Gimana cara paling praktis kejar sisa target proteinku hari ini tanpa kelebihan kalori minyak?",
    bgClass: "bg-bento-blue",
  },
  {
    label: "Tips pola tidur & recovery",
    prompt:
      "Kasih tips jam tidur & recovery otot supaya progres programku makin optimal.",
    bgClass: "bg-bento-lavender",
  },
  {
    label: "Cek kalori jajanan",
    prompt:
      "Kalau lagi pengen jajan sore atau ngopi susu, gimana triknya biar nggak ngerusak defisit/target harianku?",
    bgClass: "bg-bento-yellow",
  },
  {
    label: "Strategi olahraga",
    prompt:
      "Saran kombinasi latihan & waktu makan sebelum/sesudah olahraga sesuai profil tubuhku dong.",
    bgClass: "bg-bento-mint",
  },
];

function mealIsoToLocalYmd(isoString?: string | null): string {
  if (!isoString) return "";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatLocalDateYmd(parsed);
}

function getLocalTimeGreetingLabel(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return "Pagi ini";
  if (hour >= 11 && hour < 15) return "Siang ini";
  if (hour >= 15 && hour < 18) return "Sore ini";
  return "Malam ini";
}

/**
 * Render teks percakapan natural (mendukung **bold** dan baris baru / bullet)
 * secara aman tanpa dangerouslySetInnerHTML.
 */
function FormattedChatText({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {paragraphs.map((para, pIdx) => {
        const lines = para.split("\n");
        return (
          <p key={pIdx} className="leading-relaxed">
            {lines.map((line, lIdx) => {
              const segments = line.split(/(\*\*[^*]+\*\*)/g);
              return (
                <React.Fragment key={lIdx}>
                  {lIdx > 0 && <br />}
                  {segments.map((seg, sIdx) => {
                    if (seg.startsWith("**") && seg.endsWith("**")) {
                      return (
                        <strong key={sIdx} className="font-extrabold">
                          {seg.slice(2, -2)}
                        </strong>
                      );
                    }
                    return <React.Fragment key={sIdx}>{seg}</React.Fragment>;
                  })}
                </React.Fragment>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function TakaAiCoachPage() {
  const { user, getAuthHeaders } = useAuth();

  const [profile, setProfile] = React.useState<UserProfileRow | null>(null);
  const [target, setTarget] = React.useState({
    daily_kcal: 2200,
    daily_protein_g: 135,
    daily_carbs_g: 220,
    daily_fat_g: 60,
  });
  const [consumed, setConsumed] = React.useState({
    kcal: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    hidden_kcal: 0,
    meal_count: 0,
  });
  const [todayMealSummaries, setTodayMealSummaries] = React.useState<string[]>(
    []
  );
  const [hydration, setHydration] = React.useState({
    ml: 1500,
    goalMl: 2500,
  });

  const [messages, setMessages] = React.useState<ChatTurn[]>([]);
  const [menus, setMenus] = React.useState<TakaRecommendedPackage[]>([]);
  const [shouldShowMenus, setShouldShowMenus] = React.useState(false);
  const [aiSource, setAiSource] = React.useState<
    "gemini_2_5_flash" | "fallback_no_key" | "fallback_error"
  >("gemini_2_5_flash");
  const [fallbackNotice, setFallbackNotice] = React.useState<string | null>(
    null
  );

  const [inputText, setInputText] = React.useState("");
  const [isThinking, setIsThinking] = React.useState(false);
  const [loggingMenuId, setLoggingMenuId] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const chatBottomRef = React.useRef<HTMLDivElement | null>(null);
  const initializedForUserRef = React.useRef<string>("");

  const userId = user?.id ?? "";
  const mealsCacheKey = userId ? `takar_meals_v2_${userId}` : "";
  const targetCacheKey = userId ? `takar_target_v2_${userId}` : "";
  const profileCacheKey = userId ? `takar_profile_v2_${userId}` : "";
  const chatSessionStorageKey = userId
    ? `takar_ai_chat_session_v2_${userId}`
    : "";

  const displayName =
    user?.username?.trim() ||
    profile?.username?.trim() ||
    user?.name?.trim() ||
    profile?.display_name?.trim() ||
    user?.email?.split("@")[0] ||
    "Sobat";

  const goalKey: keyof typeof GOAL_BADGE_MAP =
    profile?.goal_program === "cutting" ||
    profile?.goal_program === "bulking" ||
    profile?.goal_program === "rekomposisi"
      ? profile.goal_program
      : "rekomposisi";

  const showToast = React.useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const scrollToLatestMessage = React.useCallback(() => {
    window.requestAnimationFrame(() => {
      chatBottomRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  }, []);

  const computeMealsSnapshot = React.useCallback((list: MealLogWithItems[]) => {
    const todayYmd = formatLocalDateYmd(new Date());
    const todayList = (Array.isArray(list) ? list : []).filter(
      (m) => mealIsoToLocalYmd(m?.logged_at) === todayYmd
    );

    let kcal = 0;
    let prot = 0;
    let carbs = 0;
    let fat = 0;
    let hidden = 0;
    const summaries: string[] = [];

    for (const m of todayList) {
      kcal += Number(m?.total_kcal) || 0;
      prot += Number(m?.total_protein_g) || 0;
      carbs += Number(m?.total_carbs_g) || 0;
      fat += Number(m?.total_fat_g) || 0;
      const itemNames: string[] = [];
      for (const it of m?.meal_items ?? []) {
        hidden += Number(it?.hidden_kcal) || 0;
        if (it?.display_name) itemNames.push(it.display_name);
      }
      if (itemNames.length > 0) {
        summaries.push(`${m.meal_type}: ${itemNames.join(", ")}`);
      }
    }

    return {
      consumed: {
        kcal: Math.round(kcal),
        protein_g: roundToOneDecimal(prot),
        carbs_g: roundToOneDecimal(carbs),
        fat_g: roundToOneDecimal(fat),
        hidden_kcal: Math.round(hidden),
        meal_count: todayList.length,
      },
      summaries,
    };
  }, []);

  const hydrateLocalContext = React.useCallback(() => {
    if (!userId) return null;
    const todayYmd = formatLocalDateYmd(new Date());
    const waterMl = readDailyHydrationMl(userId, todayYmd);
    const waterGoalMl = readHydrationGoalMl(userId);
    setHydration({ ml: waterMl, goalMl: waterGoalMl });

    let resolvedProfile = buildDefaultUserProfile(userId, user?.name);
    let resolvedTarget = {
      daily_kcal: 2200,
      daily_protein_g: 135,
      daily_carbs_g: 220,
      daily_fat_g: 60,
    };
    let resolvedMeals: MealLogWithItems[] = [];

    try {
      const rawP = localStorage.getItem(profileCacheKey);
      if (rawP) {
        resolvedProfile = {
          ...resolvedProfile,
          ...(JSON.parse(rawP) as Partial<UserProfileRow>),
        };
      }
      const rawT = localStorage.getItem(targetCacheKey);
      if (rawT) {
        const t = JSON.parse(rawT) as Partial<UserTargetRow>;
        resolvedTarget = {
          daily_kcal: Number(t?.daily_kcal) || 2200,
          daily_protein_g: Number(t?.daily_protein_g) || 135,
          daily_carbs_g: Number(t?.daily_carbs_g) || 220,
          daily_fat_g: Number(t?.daily_fat_g) || 60,
        };
      }
      const rawM = localStorage.getItem(mealsCacheKey);
      if (rawM) {
        const parsedM = JSON.parse(rawM) as MealLogWithItems[];
        if (Array.isArray(parsedM)) resolvedMeals = parsedM;
      }
    } catch {
      // Abaikan error storage
    }

    const snap = computeMealsSnapshot(resolvedMeals);
    setProfile(resolvedProfile);
    setTarget(resolvedTarget);
    setConsumed(snap.consumed);
    setTodayMealSummaries(snap.summaries);

    return {
      profile: resolvedProfile,
      target: resolvedTarget,
      consumed: snap.consumed,
      summaries: snap.summaries,
      hydration: { ml: waterMl, goalMl: waterGoalMl },
    };
  }, [
    userId,
    user?.name,
    profileCacheKey,
    targetCacheKey,
    mealsCacheKey,
    computeMealsSnapshot,
  ]);

  // Sinkronisasi otomatis saat Custom Profil diperbarui dari /profil
  React.useEffect(() => {
    if (!userId) return;
    const handleSync = () => {
      hydrateLocalContext();
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, handleSync);
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, handleSync);
  }, [userId, hydrateLocalContext]);

  const buildApiContextPayload = React.useCallback(
    (override?: ReturnType<typeof hydrateLocalContext>) => {
      const p = override?.profile ?? profile;
      const t = override?.target ?? target;
      const c = override?.consumed ?? consumed;
      const s = override?.summaries ?? todayMealSummaries;
      const h = override?.hydration ?? hydration;
      const rawGoal = p?.goal_program;
      const gKey: keyof typeof GOAL_BADGE_MAP =
        rawGoal === "cutting" ||
        rawGoal === "bulking" ||
        rawGoal === "rekomposisi"
          ? rawGoal
          : "rekomposisi";

      const resolvedName =
        user?.username?.trim() ||
        p?.username?.trim() ||
        user?.name?.trim() ||
        p?.display_name?.trim() ||
        user?.email?.split("@")[0] ||
        "Sobat";

      return {
        userName: resolvedName,
        gender: p?.gender === "wanita" ? ("wanita" as const) : ("pria" as const),
        age: Number(p?.age) || 25,
        weightKg: Number(p?.weight_kg) || 68,
        heightCm: Number(p?.height_cm) || 170,
        bmi: Number(p?.bmi) || 23.5,
        goal: GOAL_BADGE_MAP[gKey].apiGoal,
        streakDays: Math.max(0, Math.floor(Number(p?.current_streak) || 0)),
        consumedKcal: Math.max(0, Math.round(Number(c?.kcal) || 0)),
        targetKcal: Math.max(800, Number(t?.daily_kcal) || 2200),
        consumedProteinG: Math.max(
          0,
          roundToOneDecimal(Number(c?.protein_g) || 0)
        ),
        targetProteinG: Math.max(30, Number(t?.daily_protein_g) || 135),
        consumedCarbsG: Math.max(
          0,
          roundToOneDecimal(Number(c?.carbs_g) || 0)
        ),
        targetCarbsG: Math.max(0, Number(t?.daily_carbs_g) || 220),
        consumedFatG: Math.max(0, roundToOneDecimal(Number(c?.fat_g) || 0)),
        targetFatG: Math.max(10, Number(t?.daily_fat_g) || 60),
        hiddenKcal: Math.max(0, Math.round(Number(c?.hidden_kcal) || 0)),
        hydrationMl: Math.max(0, Number(h?.ml) || 0),
        hydrationGoalMl: Math.max(500, Number(h?.goalMl) || 2500),
        todayMealsSummary: s,
        localTimeLabel: getLocalTimeGreetingLabel(),
      };
    },
    [profile, target, consumed, todayMealSummaries, hydration, user]
  );

  // Simpan sesi percakapan ke sessionStorage agar mulus saat berpindah tab
  const persistChatSession = React.useCallback(
    (
      nextMessages: ChatTurn[],
      nextMenus: TakaRecommendedPackage[],
      nextShowMenus: boolean,
      nextSource: "gemini_2_5_flash" | "fallback_no_key" | "fallback_error",
      nextNotice: string | null
    ) => {
      if (!chatSessionStorageKey) return;
      try {
        sessionStorage.setItem(
          chatSessionStorageKey,
          JSON.stringify({
            messages: nextMessages.slice(-20),
            menus: nextMenus,
            shouldShowMenus: nextShowMenus,
            aiSource: nextSource,
            fallbackNotice: nextNotice,
          })
        );
      } catch {
        // Abaikan error storage
      }
    },
    [chatSessionStorageKey]
  );

  const sendMessageToTaka = React.useCallback(
    async (
      promptText: string,
      priorTurns: ChatTurn[],
      contextOverride?: ReturnType<typeof hydrateLocalContext>
    ) => {
      const cleanPrompt = promptText.trim();
      if (!cleanPrompt) return;

      const userTurn: ChatTurn = {
        id: `u-${Date.now()}`,
        role: "user",
        text: cleanPrompt,
      };

      const nextHistoryWithUser = [...priorTurns, userTurn];
      setMessages(nextHistoryWithUser);
      setIsThinking(true);
      scrollToLatestMessage();

      try {
        const res = await fetch("/api/taka-ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: cleanPrompt,
            history: priorTurns.map((t) => ({ role: t.role, text: t.text })),
            context: buildApiContextPayload(contextOverride),
          }),
        });

        if (!res.ok) {
          throw new Error("Respon server tidak berhasil.");
        }

        const data = (await res.json()) as TakaChatApiResponse;
        const aiTurn: ChatTurn = {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          text:
            data?.reply ||
            "Siap! Yuk kita atur strategi makan dan pemulihan tubuhmu hari ini.",
        };

        const updatedMessages = [...nextHistoryWithUser, aiTurn];
        const safeMenus = Array.isArray(data?.menus) ? data.menus : [];
        const showCards = Boolean(data?.should_show_menus && safeMenus.length > 0);
        const resolvedSource = data?.source ?? "gemini_2_5_flash";
        const resolvedNotice = data?.notice ?? null;

        setMessages(updatedMessages);
        setMenus(safeMenus);
        setShouldShowMenus(showCards);
        setAiSource(resolvedSource);
        setFallbackNotice(resolvedNotice);
        persistChatSession(
          updatedMessages,
          safeMenus,
          showCards,
          resolvedSource,
          resolvedNotice
        );
      } catch {
        const fallbackTurn: ChatTurn = {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          text: `Maaf ${displayName}, koneksi ke server sedang agak padat. Tapi tenang, sisa targetmu hari ini tetap tersimpan aman — coba kirim ulang pertanyaanmu sebentar lagi ya!`,
        };
        const updatedMessages = [...nextHistoryWithUser, fallbackTurn];
        setMessages(updatedMessages);
        setAiSource("fallback_error");
        setFallbackNotice(
          "Jaringan sempat terputus — silakan kirim pesan kembali."
        );
      } finally {
        setIsThinking(false);
        scrollToLatestMessage();
      }
    },
    [
      buildApiContextPayload,
      displayName,
      persistChatSession,
      scrollToLatestMessage,
    ]
  );

  // Inisialisasi konteks real-time & sesi chat awal (1x per userId)
  React.useEffect(() => {
    if (!userId || initializedForUserRef.current === userId) return;
    initializedForUserRef.current = userId;

    const localCtx = hydrateLocalContext();

    // Sinkronkan data terbaru dari Supabase di latar belakang tanpa memblokir UI
    const headers = getAuthHeaders();
    Promise.all([
      fetch("/api/profile", { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/targets", { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/meals", { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(
        ([profRes, targRes, mealsRes]: [
          { profile?: UserProfileRow; source?: string } | null,
          { target?: UserTargetRow; source?: string } | null,
          { meals?: MealLogWithItems[]; source?: string } | null,
        ]) => {
          if (profRes?.profile && profRes.source === "supabase") {
            setProfile((prev) => ({
              ...(prev ?? buildDefaultUserProfile(userId)),
              ...profRes.profile,
            }));
          }
          if (targRes?.target && targRes.source === "supabase") {
            setTarget({
              daily_kcal: Number(targRes.target.daily_kcal) || 2200,
              daily_protein_g: Number(targRes.target.daily_protein_g) || 135,
              daily_carbs_g: Number(targRes.target.daily_carbs_g) || 220,
              daily_fat_g: Number(targRes.target.daily_fat_g) || 60,
            });
          }
          if (mealsRes?.meals && mealsRes.source === "supabase") {
            const snap = computeMealsSnapshot(mealsRes.meals);
            setConsumed(snap.consumed);
            setTodayMealSummaries(snap.summaries);
          }
        }
      )
      .catch(() => undefined);

    // Pulihkan riwayat chat sesi ini bila sudah ada agar percakapan berlanjut mulus
    if (chatSessionStorageKey) {
      try {
        const cachedChat = sessionStorage.getItem(chatSessionStorageKey);
        if (cachedChat) {
          const parsed = JSON.parse(cachedChat) as {
            messages?: ChatTurn[];
            menus?: TakaRecommendedPackage[];
            shouldShowMenus?: boolean;
            aiSource?: "gemini_2_5_flash" | "fallback_no_key" | "fallback_error";
            fallbackNotice?: string | null;
          };
          if (Array.isArray(parsed?.messages) && parsed.messages.length > 0) {
            setMessages(parsed.messages);
            setMenus(Array.isArray(parsed.menus) ? parsed.menus : []);
            setShouldShowMenus(Boolean(parsed.shouldShowMenus));
            if (parsed.aiSource) setAiSource(parsed.aiSource);
            setFallbackNotice(parsed.fallbackNotice ?? null);
            return;
          }
        }
      } catch {
        // Abaikan error storage
      }
    }

    // Jika sesi baru, mulai sapaan konsultasi kontekstual sesuai sisa kalori & protein user
    const remKcal = Math.max(
      0,
      Math.round(
        (localCtx?.target.daily_kcal ?? 2200) -
          (localCtx?.consumed.kcal ?? 0)
      )
    );
    const remProt = Math.max(
      0,
      roundToOneDecimal(
        (localCtx?.target.daily_protein_g ?? 135) -
          (localCtx?.consumed.protein_g ?? 0)
      )
    );

    const starterPrompt = `Sisa ruang kaloriku hari ini ${remKcal.toLocaleString("id-ID")} kkal dan masih butuh ${remProt}g protein. Enaknya makan apa ya untuk ${getLocalTimeGreetingLabel().toLowerCase()}?`;
    void sendMessageToTaka(starterPrompt, [], localCtx);
  }, [
    userId,
    chatSessionStorageKey,
    getAuthHeaders,
    hydrateLocalContext,
    computeMealsSnapshot,
    sendMessageToTaka,
  ]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || isThinking) return;
    setInputText("");
    void sendMessageToTaka(text, messages);
  };

  const handleQuickPromptClick = (promptText: string) => {
    if (isThinking) return;
    void sendMessageToTaka(promptText, messages);
  };

  const handleResetConversation = () => {
    if (isThinking) return;
    if (chatSessionStorageKey) {
      try {
        sessionStorage.removeItem(chatSessionStorageKey);
      } catch {
        // Abaikan
      }
    }
    const greetingTurn: ChatTurn = {
      id: `a-welcome-${Date.now()}`,
      role: "assistant",
      text: `Hai **${displayName}**! Sesi obrolan baru sudah siap. Mau diskusi soal menu makan hari ini, cara kejar sisa protein, cek jajanan, olahraga, atau pola tidur? Ceritakan aja!`,
    };
    setMessages([greetingTurn]);
    setMenus([]);
    setShouldShowMenus(false);
    persistChatSession([greetingTurn], [], false, aiSource, fallbackNotice);
  };

  const handleLogRecommendedPackage = async (pkg: TakaRecommendedPackage) => {
    if (loggingMenuId) return;
    setLoggingMenuId(pkg.id);

    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          meal_type: pkg.meal_type || "makan_malam",
          image_url: null,
          reference_calibrated: false,
          total_kcal: pkg.kcal,
          total_protein_g: pkg.protein_g,
          total_carbs_g: pkg.carbs_g,
          total_fat_g: pkg.fat_g,
          items: pkg.items,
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
        kcal: prev.kcal + pkg.kcal,
        protein_g: roundToOneDecimal(prev.protein_g + pkg.protein_g),
        carbs_g: roundToOneDecimal(prev.carbs_g + pkg.carbs_g),
        fat_g: roundToOneDecimal(prev.fat_g + pkg.fat_g),
        hidden_kcal: prev.hidden_kcal + pkg.hidden_kcal,
        meal_count: prev.meal_count + 1,
      }));
      setTodayMealSummaries((prev) => [
        ...prev,
        `${pkg.meal_type}: ${pkg.title}`,
      ]);
      showToast(`Paket "${pkg.title}" tercatat ke Log Makan hari ini!`);
    } catch {
      showToast("Koneksi terganggu saat menyimpan paket menu.");
    } finally {
      setLoggingMenuId(null);
    }
  };

  if (!user) {
    return <BentoInlineLoader message="Menyiapkan TAKA AI Coach..." />;
  }

  const remainingKcal = Math.max(0, Math.round(target.daily_kcal - consumed.kcal));
  const remainingProt = Math.max(
    0,
    roundToOneDecimal(target.daily_protein_g - consumed.protein_g)
  );
  const primaryRec = shouldShowMenus ? menus[0] : undefined;
  const secondaryRec = shouldShowMenus ? menus[1] : undefined;
  const lastAssistantId =
    [...messages].reverse().find((m) => m.role === "assistant")?.id ?? "";

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-36 transition-colors duration-200">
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
          1. HEADER TAKA AI COACH + AVATAR ROBOT 3D + RESET & BADGE GOAL
          ==================================================================== */}
      <header className="flex items-center justify-between px-5 pb-2.5 pt-[max(1.35rem,calc(env(safe-area-inset-top)+0.6rem))]">
        <div className="flex items-center gap-3">
          <div className="relative flex h-[46px] w-[46px] shrink-0 items-center justify-center overflow-visible rounded-full bg-[#EFE9FF] dark:bg-[#231F38]">
            <img
              src="/assets/3d/robot-ai.png"
              alt="Maskot TAKA AI"
              decoding="async"
              className="bento-3d-shadow pointer-events-none absolute -top-2.5 h-[60px] w-[47px] select-none object-contain"
            />
          </div>

          <div>
            <h1 className="text-[18px] font-extrabold tracking-[-0.03em] text-ink">
              TAKA AI Coach
            </h1>
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F766E] dark:text-bento-mint">
              <span className="h-2 w-2 rounded-full bg-bento-mint" />
              <span>
                {aiSource === "gemini_2_5_flash"
                  ? "Gemini 2.5 Flash • Kontekstual"
                  : "Mode Terkalibrasi TKPI"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleResetConversation}
            title="Mulai topik percakapan baru"
            aria-label="Reset percakapan TAKA AI"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface text-ink-secondary transition-transform hover:scale-105 hover:text-ink active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.1} />
          </button>

          <span className="rounded-full bg-bento-lavender px-3 py-1 text-[11.5px] font-extrabold text-[#111111]">
            {GOAL_BADGE_MAP[goalKey].badge}
          </span>
        </div>
      </header>

      {/* Live Context Strip (Sisa Kalori, Sisa Protein & Air Hari Ini) */}
      <div className="px-5 pb-1.5">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-surface px-3.5 py-2 text-[11px] font-bold tabular-nums text-ink-secondary">
          <span className="inline-flex items-center gap-1 text-ink">
            <Sparkles className="h-3 w-3 text-bento-pink" strokeWidth={2.3} />
            <span>Sisa: {remainingKcal.toLocaleString("id-ID")} kkal</span>
          </span>
          <span>Kurang {remainingProt}g P</span>
          <span>Air {(hydration.ml / 1000).toFixed(1)}L</span>
        </div>

        {fallbackNotice && (
          <p className="mt-1.5 rounded-2xl bg-bento-yellow/25 px-3 py-1.5 text-[10.5px] font-semibold text-ink dark:bg-bento-yellow/15 dark:text-bento-yellow">
            {fallbackNotice}
          </p>
        )}
      </div>

      <main className="flex flex-1 flex-col justify-between space-y-5 px-5 pt-2">
        {/* ==================================================================
            2. MULTI-TURN CONVERSATION STREAM + THINKING INDICATOR
            ================================================================== */}
        <div className="space-y-4" aria-live="polite">
          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-[24px] rounded-br-md bg-[#111111] px-4 py-3.5 text-[13px] font-medium leading-[1.6] text-white shadow-soft dark:bg-[#221E35]">
                    {msg.text}
                  </div>
                </div>
              );
            }

            const showMascotOnThisBubble =
              !isThinking && msg.id === lastAssistantId;

            return (
              <div
                key={msg.id}
                className={[
                  "relative overflow-visible rounded-[24px] rounded-tl-md border border-hairline bg-surface py-4 pl-5 text-[13px] font-medium leading-[1.65] text-ink shadow-soft",
                  showMascotOnThisBubble ? "pr-[86px]" : "pr-5",
                ].join(" ")}
              >
                <div className="space-y-2.5">
                  <FormattedChatText text={msg.text} />
                </div>

                {showMascotOnThisBubble && (
                  <img
                    src="/assets/3d/robot-ai.png"
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    className="bento-3d-shadow pointer-events-none absolute -right-1.5 -top-3 z-20 h-[80px] w-[62px] select-none object-contain"
                  />
                )}
              </div>
            );
          })}

          {/* Smooth Typing / Thinking Animation Bubble */}
          {isThinking && (
            <div className="relative overflow-visible rounded-[24px] rounded-tl-md border border-hairline bg-surface py-4 pl-5 pr-[86px] shadow-soft">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 animate-bounce rounded-full bg-bento-lavender"
                    style={{ animationDelay: "0ms" }}
                  />
                  <span
                    className="h-2 w-2 animate-bounce rounded-full bg-bento-pink"
                    style={{ animationDelay: "140ms" }}
                  />
                  <span
                    className="h-2 w-2 animate-bounce rounded-full bg-bento-yellow"
                    style={{ animationDelay: "280ms" }}
                  />
                </span>
                <span className="text-[12.5px] font-semibold text-ink-secondary">
                  TAKA sedang meracik saran untukmu...
                </span>
              </div>

              <img
                src="/assets/3d/robot-ai.png"
                alt=""
                aria-hidden="true"
                decoding="async"
                className="bento-3d-shadow animate-taka-float pointer-events-none absolute -right-1.5 -top-3 z-20 h-[80px] w-[62px] select-none object-contain"
              />
            </div>
          )}

          {/* ================================================================
              3. BENTO REKOMENDASI #1 (MINT #6EE7B7) — DETERMINISTIC TKPI
              ================================================================ */}
          {primaryRec && (
            <section className="rounded-[28px] bg-bento-mint p-5 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-[1.01]">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-extrabold text-[#111111]">
                  Rekomendasi #1
                </span>
                <span className="font-mono text-[12.5px] font-extrabold tabular-nums text-[#111111]">
                  +{primaryRec.protein_g}g P • {primaryRec.kcal} kkal
                </span>
              </div>

              <h2 className="mt-3 text-[16px] font-extrabold leading-snug tracking-[-0.02em] text-[#111111]">
                {primaryRec.title}
              </h2>

              <p className="mt-1.5 font-sans text-[12.5px] font-semibold leading-relaxed text-[#111111]/80">
                {primaryRec.portion_note}
              </p>

              <p className="mt-2 font-sans text-[12.5px] font-medium leading-relaxed text-[#0F3D29]">
                {primaryRec.reason}
              </p>

              <button
                type="button"
                disabled={loggingMenuId === primaryRec.id}
                onClick={() => void handleLogRecommendedPackage(primaryRec)}
                className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-[13px] font-extrabold text-white transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-65"
              >
                {loggingMenuId === primaryRec.id ? (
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

          {/* ================================================================
              4. BENTO REKOMENDASI #2 / OPSI ALTERNATIF (WARM YELLOW #FFC145)
              ================================================================ */}
          {secondaryRec && (
            <div className="rounded-[26px] bg-bento-yellow p-5 text-[#111111] shadow-soft">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <p className="text-[14.5px] font-extrabold tracking-[-0.01em] text-[#111111]">
                    Alternatif: {secondaryRec.title}
                  </p>
                  <p className="font-sans text-[12.5px] font-semibold leading-relaxed text-[#111111]/80">
                    <span className="font-mono font-bold tabular-nums">
                      {secondaryRec.kcal} kkal • +{secondaryRec.protein_g}g Protein
                    </span>{" "}
                    — {secondaryRec.portion_note}
                  </p>
                  <p className="font-sans text-[12.5px] font-medium leading-relaxed text-[#111111]/85">
                    {secondaryRec.reason}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={loggingMenuId === secondaryRec.id}
                onClick={() => void handleLogRecommendedPackage(secondaryRec)}
                className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#111111] text-[12.5px] font-extrabold text-white transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-65"
              >
                {loggingMenuId === secondaryRec.id ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Mencatat...</span>
                  </>
                ) : (
                  <span>+ Catat Paket Menu Ini</span>
                )}
              </button>
            </div>
          )}

          <div ref={chatBottomRef} />
        </div>

        {/* ==================================================================
            5. BOTTOM COMPOSER: QUICK PROMPT CHIPS + PROPORTIONAL CHAT INPUT
            ================================================================== */}
        <div className="space-y-3 pb-4 pt-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {QUICK_PROMPT_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isThinking}
                onClick={() => handleQuickPromptClick(chip.prompt)}
                className={`shrink-0 rounded-full ${chip.bgClass} px-3.5 py-2 text-[11.5px] font-extrabold text-[#111111] shadow-xs transition-transform hover:scale-105 active:scale-95 disabled:opacity-55`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="flex h-[50px] items-center gap-2.5 rounded-full border border-hairline bg-surface pl-4 pr-1.5 shadow-soft focus-within:border-bento-lavender"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Tanya menu, protein, atau porsi makan..."
              aria-label="Ketik pesan konsultasi ke TAKA AI"
              className="min-w-0 flex-1 bg-transparent text-[13px] font-medium text-ink placeholder:text-ink-secondary focus:outline-none"
            />
            <button
              type="submit"
              disabled={isThinking || !inputText.trim()}
              aria-label="Kirim pesan ke TAKA AI"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111111] text-white transition-transform hover:scale-105 active:scale-95 disabled:opacity-45 dark:bg-white dark:text-[#111111]"
            >
              {isThinking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" strokeWidth={2.3} />
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
