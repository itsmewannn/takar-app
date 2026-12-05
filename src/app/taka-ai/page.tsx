"use client";

import * as React from "react";
import { ArrowRight, Check, Loader2, MessageSquare, RotateCcw } from "lucide-react";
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

  void lastAssistantId;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-28 transition-colors duration-200">
      {toastMsg && (
        <div className="fixed inset-x-0 top-4 z-50 mx-auto flex max-w-[380px] items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 rounded-[10px] border border-hairline bg-ink px-4 py-2.5 text-[13px] font-medium text-canvas shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <Check className="h-4 w-4 text-[#4CC38A]" strokeWidth={1.5} />
            <span>{toastMsg}</span>
          </div>
        </div>
      )}

      {/* 1. HEADER — Quiet chrome, no stock 3D robot */}
      <header className="flex items-center justify-between px-4 pb-3 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.5rem))]">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <MessageSquare className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </span>

          <div>
            <h1 className="text-[18px] font-medium leading-tight tracking-[-0.015em] text-ink">
              TAKA AI
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] font-normal text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4CC38A]" />
              <span>
                {aiSource === "gemini_2_5_flash"
                  ? "Kontekstual · TKPI"
                  : "Terkalibrasi TKPI"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-[8px] border border-hairline bg-surface px-2.5 py-1 font-mono text-[12px] text-ink-secondary">
            {GOAL_BADGE_MAP[goalKey].badge}
          </span>
          <button
            type="button"
            onClick={handleResetConversation}
            title="Mulai topik percakapan baru"
            aria-label="Reset percakapan TAKA AI"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-hairline bg-surface text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Live Context Strip */}
      <div className="px-4 pb-2">
        <div className="flex items-center justify-between gap-2 rounded-[12px] border border-hairline bg-surface px-3.5 py-2 font-mono text-[12px] tabular-nums text-ink-secondary">
          <span className="text-ink">
            Sisa {remainingKcal.toLocaleString("id-ID")} kkal
          </span>
          <span>Kurang {remainingProt} g P</span>
          <span>Air {(hydration.ml / 1000).toFixed(1).replace(".", ",")} L</span>
        </div>

        {fallbackNotice && (
          <p className="mt-2 rounded-[10px] border border-hairline bg-subtle px-3 py-2 text-[12px] font-normal text-ink-secondary">
            {fallbackNotice}
          </p>
        )}
      </div>

      <main className="flex flex-1 flex-col justify-between space-y-4 px-4 pt-1">
        {/* 2. MULTI-TURN CONVERSATION STREAM */}
        <div className="space-y-3" aria-live="polite">
          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-[14px] rounded-br-[4px] bg-ink px-4 py-3 text-[13.5px] font-normal leading-relaxed text-canvas">
                    {msg.text}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className="rounded-[14px] rounded-tl-[4px] border border-hairline bg-surface px-4 py-3.5 text-[13.5px] font-normal leading-relaxed text-ink"
              >
                <FormattedChatText text={msg.text} />
              </div>
            );
          })}

          {/* Calm Thinking Indicator */}
          {isThinking && (
            <div className="rounded-[14px] rounded-tl-[4px] border border-hairline bg-surface px-4 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-normal text-ink-secondary">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" strokeWidth={1.5} />
                <span>Menyusun saran sesuai sisa makromu</span>
              </div>
            </div>
          )}

          {/* 3. REKOMENDASI #1 — Deterministic TKPI */}
          {primaryRec && (
            <section className="rounded-[16px] border border-[var(--color-accent)]/35 bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-medium text-[var(--color-accent)]">
                  Rekomendasi utama
                </span>
                <span className="font-mono text-[12px] font-medium tabular-nums text-ink">
                  +{primaryRec.protein_g} g P · {primaryRec.kcal} kkal
                </span>
              </div>

              <h2 className="mt-2 text-[15px] font-medium leading-snug text-ink">
                {primaryRec.title}
              </h2>

              <p className="mt-1 font-mono text-[12px] font-normal text-ink-secondary">
                {primaryRec.portion_note}
              </p>

              <p className="mt-1.5 text-[13px] font-normal leading-relaxed text-ink-secondary">
                {primaryRec.reason}
              </p>

              <button
                type="button"
                disabled={loggingMenuId === primaryRec.id}
                onClick={() => void handleLogRecommendedPackage(primaryRec)}
                className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-[var(--color-accent-hover)] active:scale-[0.98] disabled:opacity-60"
              >
                {loggingMenuId === primaryRec.id ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                    <span>Mencatat paket</span>
                  </>
                ) : (
                  <span>Catat paket menu ini</span>
                )}
              </button>
            </section>
          )}

          {/* 4. REKOMENDASI #2 — Alternatif */}
          {secondaryRec && (
            <div className="rounded-[16px] border border-hairline bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                  Alternatif
                </span>
                <span className="font-mono text-[12px] font-medium tabular-nums text-ink">
                  +{secondaryRec.protein_g} g P · {secondaryRec.kcal} kkal
                </span>
              </div>

              <p className="mt-1.5 text-[14px] font-medium text-ink">
                {secondaryRec.title}
              </p>
              <p className="mt-0.5 font-mono text-[12px] text-ink-secondary">
                {secondaryRec.portion_note}
              </p>
              <p className="mt-1 text-[13px] font-normal text-ink-secondary">
                {secondaryRec.reason}
              </p>

              <button
                type="button"
                disabled={loggingMenuId === secondaryRec.id}
                onClick={() => void handleLogRecommendedPackage(secondaryRec)}
                className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] border border-hairline bg-subtle text-[13px] font-medium text-ink transition-colors duration-150 hover:border-[var(--color-accent)] active:scale-[0.98] disabled:opacity-60"
              >
                {loggingMenuId === secondaryRec.id ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                    <span>Mencatat</span>
                  </>
                ) : (
                  <span>Catat alternatif ini</span>
                )}
              </button>
            </div>
          )}

          <div ref={chatBottomRef} />
        </div>

        {/* 5. BOTTOM COMPOSER: QUIET PROMPT CHIPS + CLEAN INPUT */}
        <div className="space-y-2 pt-2">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {QUICK_PROMPT_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isThinking}
                onClick={() => handleQuickPromptClick(chip.prompt)}
                className="h-8 shrink-0 rounded-[8px] border border-hairline bg-surface px-3 text-[12px] font-normal text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink active:scale-[0.98] disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="flex h-12 items-center gap-2 rounded-[12px] border border-hairline bg-surface pl-3.5 pr-1.5 focus-within:border-[var(--color-accent)]"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Tanya menu, protein, atau porsi harian"
              aria-label="Ketik pesan konsultasi ke TAKA AI"
              className="min-w-0 flex-1 bg-transparent text-[14px] font-normal text-ink placeholder:text-[var(--color-ink-muted)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isThinking || !inputText.trim()}
              aria-label="Kirim pesan ke TAKA AI"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[var(--color-accent)] text-white transition-colors duration-150 hover:bg-[var(--color-accent-hover)] active:scale-[0.98] disabled:opacity-40"
            >
              {isThinking ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              ) : (
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
