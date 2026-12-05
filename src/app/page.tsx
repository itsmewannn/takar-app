"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  MessageSquare,
  Moon,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Utensils,
} from "lucide-react";
import { PROFILE_UPDATED_EVENT, useAuth } from "@/components/AuthProvider";
import { MealTimelineList } from "@/components/dashboard/MealTimelineList";
import { BentoInlineLoader } from "@/components/SplashScreen";
import { useThemeMode } from "@/components/ThemeProvider";
import { UserAvatar } from "@/components/UserAvatar";

const ManualFoodDrawer = dynamic(
  () =>
    import("@/components/review/ManualFoodDrawer").then(
      (m) => m.ManualFoodDrawer
    ),
  { ssr: false }
);
const StreakBadgeDrawer = dynamic(
  () =>
    import("@/components/streak/StreakBadgeDrawer").then(
      (m) => m.StreakBadgeDrawer
    ),
  { ssr: false }
);
const StreakCelebrationModal = dynamic(
  () =>
    import("@/components/streak/StreakCelebrationModal").then(
      (m) => m.StreakCelebrationModal
    ),
  { ssr: false }
);
const MonthlyMilestoneModal = dynamic(
  () =>
    import("@/components/streak/MonthlyMilestoneModal").then(
      (m) => m.MonthlyMilestoneModal
    ),
  { ssr: false }
);
import {
  REVIEW_SESSION_STORAGE_KEY,
  type StoredReviewSession,
} from "@/hooks/useMealCalculator";
import {
  buildDefaultUserProfile,
  evaluateStreakProgress,
  formatLocalDateYmd,
} from "@/lib/body-profile-engine";
import {
  formatLiters,
  GLASS_VOLUME_ML,
  readDailyHydrationMl,
  readHydrationGoalMl,
  writeDailyHydrationMl,
} from "@/lib/hydration-storage";
import { buildCalculatedItem, roundToOneDecimal } from "@/lib/nutrition-engine";
import type {
  MealLogWithItems,
  UserProfileRow,
  UserTargetRow,
} from "@/types/database.types";
import type { CookingMethod, TkpiFood } from "@/types/nutrition.types";

const DEFAULT_TARGET: UserTargetRow = {
  id: "default-user",
  daily_kcal: 2200,
  daily_protein_g: 135,
  daily_carbs_g: 240,
  daily_fat_g: 65,
};

const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function safePositiveNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function safeNonNegativeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function sanitizeTarget(raw: unknown, userId: string): UserTargetRow {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    id: typeof obj.id === "string" && obj.id ? obj.id : userId || "default-user",
    user_id: userId || undefined,
    daily_kcal: safePositiveNumber(obj.daily_kcal, DEFAULT_TARGET.daily_kcal),
    daily_protein_g: safePositiveNumber(
      obj.daily_protein_g,
      DEFAULT_TARGET.daily_protein_g
    ),
    daily_carbs_g: safeNonNegativeNumber(
      obj.daily_carbs_g,
      DEFAULT_TARGET.daily_carbs_g
    ),
    daily_fat_g: safePositiveNumber(obj.daily_fat_g, DEFAULT_TARGET.daily_fat_g),
  };
}

function sanitizeProfile(
  raw: unknown,
  userId: string,
  fallbackName?: string | null
): UserProfileRow {
  const base = buildDefaultUserProfile(userId || "default-user", fallbackName);
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;
  const history = Array.isArray(obj.streak_history)
    ? obj.streak_history.filter((x): x is string => typeof x === "string")
    : [];

  const goal = obj.goal_program;
  const safeGoal: UserProfileRow["goal_program"] =
    goal === "cutting" || goal === "bulking" || goal === "rekomposisi"
      ? goal
      : "rekomposisi";

  return {
    ...base,
    user_id: userId || base.user_id,
    display_name:
      typeof obj.display_name === "string"
        ? obj.display_name
        : fallbackName ?? base.display_name,
    username: typeof obj.username === "string" ? obj.username : null,
    bio: typeof obj.bio === "string" ? obj.bio : null,
    avatar_url: typeof obj.avatar_url === "string" ? obj.avatar_url : null,
    avatar_preset:
      typeof obj.avatar_preset === "string" ? obj.avatar_preset : null,
    weight_kg: safePositiveNumber(obj.weight_kg, base.weight_kg),
    height_cm: safePositiveNumber(obj.height_cm, base.height_cm),
    bmi: safePositiveNumber(obj.bmi, base.bmi),
    tdee_kcal: safePositiveNumber(obj.tdee_kcal, base.tdee_kcal),
    target_kcal: safePositiveNumber(obj.target_kcal, base.target_kcal),
    target_protein_g: safePositiveNumber(
      obj.target_protein_g,
      base.target_protein_g
    ),
    target_carbs_g: safeNonNegativeNumber(
      obj.target_carbs_g,
      base.target_carbs_g
    ),
    target_fat_g: safePositiveNumber(obj.target_fat_g, base.target_fat_g),
    current_streak: Math.floor(safeNonNegativeNumber(obj.current_streak, 0)),
    longest_streak: Math.floor(safeNonNegativeNumber(obj.longest_streak, 0)),
    last_logged_date:
      typeof obj.last_logged_date === "string" && obj.last_logged_date
        ? obj.last_logged_date.slice(0, 10)
        : null,
    streak_history: history,
    last_celebrated_month: Math.floor(
      safeNonNegativeNumber(obj.last_celebrated_month, 0)
    ),
    onboarding_completed: Boolean(obj.onboarding_completed),
  };
}

function sanitizeMeals(raw: unknown): MealLogWithItems[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "string")
    )
    .map((m) => ({
      id: String(m.id),
      user_id: typeof m.user_id === "string" ? m.user_id : undefined,
      logged_at:
        typeof m.logged_at === "string"
          ? m.logged_at
          : new Date().toISOString(),
      meal_type:
        m.meal_type === "sarapan" ||
        m.meal_type === "makan_siang" ||
        m.meal_type === "makan_malam" ||
        m.meal_type === "camilan"
          ? m.meal_type
          : "makan_siang",
      image_url: typeof m.image_url === "string" ? m.image_url : null,
      total_kcal: Math.round(safeNonNegativeNumber(m.total_kcal, 0)),
      total_protein_g: safeNonNegativeNumber(m.total_protein_g, 0),
      total_carbs_g: safeNonNegativeNumber(m.total_carbs_g, 0),
      total_fat_g: safeNonNegativeNumber(m.total_fat_g, 0),
      reference_calibrated: Boolean(m.reference_calibrated),
      meal_items: Array.isArray(m.meal_items) ? m.meal_items : [],
    }));
}

function formatShortHeaderDate(date: Date): string {
  try {
    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
    });
  } catch {
    return "Today";
  }
}

function mealIsoToLocalYmd(isoString?: string | null): string {
  if (!isoString) return "";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatLocalDateYmd(parsed);
}

function buildWeekStrip(
  centerToday: Date,
  loggedDatesSet: Set<string>
): Array<{
  dayShort: string;
  dayNumber: string;
  ymd: string;
  hasStar: boolean;
  isToday: boolean;
}> {
  const todayYmd = formatLocalDateYmd(centerToday);
  const sunday = new Date(centerToday);
  sunday.setDate(centerToday.getDate() - centerToday.getDay());

  return DAY_NAMES_EN.map((dayShort, idx) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + idx);
    const ymd = formatLocalDateYmd(d);
    return {
      dayShort,
      dayNumber: String(d.getDate()).padStart(2, "0"),
      ymd,
      hasStar: loggedDatesSet.has(ymd),
      isToday: ymd === todayYmd,
    };
  });
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, getAuthHeaders } = useAuth();
  const { theme, toggleTheme } = useThemeMode();

  const [target, setTarget] = React.useState<UserTargetRow>(DEFAULT_TARGET);
  const [profile, setProfile] = React.useState<UserProfileRow | null>(null);
  const [allMeals, setAllMeals] = React.useState<MealLogWithItems[]>([]);
  const [mealsLoaded, setMealsLoaded] = React.useState(false);

  const [todayDateObj, setTodayDateObj] = React.useState<Date>(() => new Date());
  const [selectedYmd, setSelectedYmd] = React.useState<string>(() =>
    formatLocalDateYmd(new Date())
  );
  const [headerDateLabel, setHeaderDateLabel] = React.useState<string>(() =>
    formatShortHeaderDate(new Date())
  );
  const [searchDrawerOpen, setSearchDrawerOpen] = React.useState(false);

  const [hydrationMl, setHydrationMl] = React.useState<number>(1500);
  const [hydrationGoalMl, setHydrationGoalMl] = React.useState<number>(2500);
  const [hydrationPulse, setHydrationPulse] = React.useState(false);

  const [streakCelebration, setStreakCelebration] = React.useState<{
    open: boolean;
    previousStreak: number;
    streakDays: number;
    isPreview: boolean;
  }>({
    open: false,
    previousStreak: 0,
    streakDays: 1,
    isPreview: false,
  });

  const [milestoneModal, setMilestoneModal] = React.useState<{
    open: boolean;
    monthNumber: number;
    streakDays: number;
    isPreview: boolean;
  }>({
    open: false,
    monthNumber: 1,
    streakDays: 30,
    isPreview: false,
  });

  const userId = user?.id ?? "";
  const displayName =
    user?.username?.trim() ||
    profile?.username?.trim() ||
    user?.name?.trim() ||
    profile?.display_name?.trim() ||
    user?.email?.split("@")[0] ||
    "Sobat Takar";
  const liveAvatarUrl = user?.avatarUrl ?? profile?.avatar_url ?? null;
  const liveAvatarPreset =
    user?.avatarPreset ?? profile?.avatar_preset ?? "pastel:lavender";

  const mealsCacheKey = userId ? `takar_meals_v2_${userId}` : "";
  const targetCacheKey = userId ? `takar_target_v2_${userId}` : "";
  const profileCacheKey = userId ? `takar_profile_v2_${userId}` : "";

  const fetchedForUserRef = React.useRef<string>("");
  const fallbackNameRef = React.useRef<string | undefined>(user?.name);
  fallbackNameRef.current = user?.name;

  // Sinkronkan perubahan Custom Profil & Target secara real-time saat kembali dari /profil
  React.useEffect(() => {
    if (!userId) return;
    const syncLocalProfileAndTarget = () => {
      try {
        const rawP = localStorage.getItem(profileCacheKey);
        if (rawP) {
          setProfile(
            sanitizeProfile(JSON.parse(rawP), userId, fallbackNameRef.current)
          );
        }
        const rawT = localStorage.getItem(targetCacheKey);
        if (rawT) {
          setTarget(sanitizeTarget(JSON.parse(rawT), userId));
        }
        setHydrationGoalMl(readHydrationGoalMl(userId));
      } catch {
        // Abaikan error storage
      }
    };

    window.addEventListener(PROFILE_UPDATED_EVENT, syncLocalProfileAndTarget);
    return () => {
      window.removeEventListener(
        PROFILE_UPDATED_EVENT,
        syncLocalProfileAndTarget
      );
    };
  }, [userId, profileCacheKey, targetCacheKey]);

  React.useEffect(() => {
    if (!userId || fetchedForUserRef.current === userId) return;
    fetchedForUserRef.current = userId;

    const initialName = fallbackNameRef.current;

    const now = new Date();
    const nowYmd = formatLocalDateYmd(now);
    setTodayDateObj(now);
    setSelectedYmd(nowYmd);
    setHeaderDateLabel(formatShortHeaderDate(now));
    setHydrationGoalMl(readHydrationGoalMl(userId));
    setHydrationMl(readDailyHydrationMl(userId, nowYmd));

    try {
      const cachedProfile = localStorage.getItem(profileCacheKey);
      if (cachedProfile) {
        setProfile(
          sanitizeProfile(JSON.parse(cachedProfile), userId, initialName)
        );
      } else {
        setProfile(buildDefaultUserProfile(userId, initialName));
      }

      const cachedTarget = localStorage.getItem(targetCacheKey);
      if (cachedTarget) {
        setTarget(sanitizeTarget(JSON.parse(cachedTarget), userId));
      } else {
        setTarget(sanitizeTarget(DEFAULT_TARGET, userId));
      }

      const cachedMeals = localStorage.getItem(mealsCacheKey);
      if (cachedMeals) {
        setAllMeals(sanitizeMeals(JSON.parse(cachedMeals)));
      } else {
        setAllMeals([]);
      }
    } catch {
      setProfile(buildDefaultUserProfile(userId, initialName));
      setTarget(sanitizeTarget(DEFAULT_TARGET, userId));
      setAllMeals([]);
    }

    let active = true;
    const headers = getAuthHeaders();

    Promise.all([
      fetch("/api/profile", { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/targets", { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/meals", { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(
        ([profileRes, targetRes, mealsRes]: [
          { profile?: unknown; source?: string } | null,
          { target?: unknown; source?: string } | null,
          { meals?: unknown; source?: string } | null,
        ]) => {
          if (!active) return;

          if (profileRes?.profile) {
            const safeProf = sanitizeProfile(
              profileRes.profile,
              userId,
              initialName
            );
            if (profileRes.source === "supabase") {
              setProfile((prev) => {
                const merged: UserProfileRow = {
                  ...safeProf,
                  username: safeProf.username ?? prev?.username ?? null,
                  bio: safeProf.bio ?? prev?.bio ?? null,
                  avatar_url: safeProf.avatar_url ?? prev?.avatar_url ?? null,
                  avatar_preset:
                    safeProf.avatar_preset ?? prev?.avatar_preset ?? null,
                };
                try {
                  localStorage.setItem(profileCacheKey, JSON.stringify(merged));
                } catch {
                  // Abaikan error storage
                }
                return merged;
              });
            } else {
              setProfile((prev) => prev ?? safeProf);
            }
          }

          if (targetRes?.target) {
            const safeTarg = sanitizeTarget(targetRes.target, userId);
            if (targetRes.source === "supabase") {
              setTarget(safeTarg);
              try {
                localStorage.setItem(targetCacheKey, JSON.stringify(safeTarg));
              } catch {
                // Abaikan error storage
              }
            }
          }

          if (mealsRes?.meals) {
            const safeServerMeals = sanitizeMeals(mealsRes.meals);
            if (mealsRes.source === "supabase") {
              setAllMeals(safeServerMeals);
              try {
                localStorage.setItem(
                  mealsCacheKey,
                  JSON.stringify(safeServerMeals)
                );
              } catch {
                // Abaikan error storage
              }
            } else if (safeServerMeals.length > 0) {
              setAllMeals((prev) => {
                const mapById = new Map<string, MealLogWithItems>();
                for (const m of [...safeServerMeals, ...prev]) {
                  if (m?.id) mapById.set(m.id, m);
                }
                const merged = Array.from(mapById.values()).sort((a, b) =>
                  (b.logged_at ?? "").localeCompare(a.logged_at ?? "")
                );
                try {
                  localStorage.setItem(mealsCacheKey, JSON.stringify(merged));
                } catch {
                  // Abaikan error storage
                }
                return merged;
              });
            }
          }
          setMealsLoaded(true);
        }
      )
      .catch(() => {
        if (!active) return;
        setProfile((prev) => prev ?? buildDefaultUserProfile(userId, initialName));
        setMealsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [
    userId,
    profileCacheKey,
    mealsCacheKey,
    targetCacheKey,
    getAuthHeaders,
  ]);

  React.useEffect(() => {
    if (!userId || !selectedYmd) return;
    setHydrationGoalMl(readHydrationGoalMl(userId));
    setHydrationMl(readDailyHydrationMl(userId, selectedYmd));

    let active = true;
    fetch(`/api/hydration?date=${encodeURIComponent(selectedYmd)}`, {
      headers: getAuthHeaders(),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (res: {
          hydration?: { amount_ml?: number; goal_ml?: number } | null;
          source?: string;
        } | null) => {
          if (!active || !res?.hydration || res.source !== "supabase") return;
          const serverMl = Number(res.hydration.amount_ml);
          if (Number.isFinite(serverMl) && serverMl >= 0) {
            setHydrationMl(
              writeDailyHydrationMl(userId, selectedYmd, serverMl)
            );
          }
          const serverGoal = Number(res.hydration.goal_ml);
          if (Number.isFinite(serverGoal) && serverGoal >= 500) {
            setHydrationGoalMl(serverGoal);
          }
        }
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [userId, selectedYmd, getAuthHeaders]);

  const handleAddWater = (deltaMl: number) => {
    if (!userId || !selectedYmd) return;
    const currentGoal = safePositiveNumber(hydrationGoalMl, 2500);
    setHydrationMl((prev) => {
      const nextMl = writeDailyHydrationMl(
        userId,
        selectedYmd,
        safeNonNegativeNumber(prev, 1500) + deltaMl
      );
      void fetch("/api/hydration", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          log_date: selectedYmd,
          amount_ml: nextMl,
          goal_ml: currentGoal,
        }),
      }).catch(() => undefined);
      return nextMl;
    });
    setHydrationPulse(true);
    window.setTimeout(() => setHydrationPulse(false), 260);
  };

  const todayYmd = React.useMemo(
    () => formatLocalDateYmd(todayDateObj),
    [todayDateObj]
  );

  const todayMeals = React.useMemo(
    () =>
      (allMeals ?? []).filter((m) => mealIsoToLocalYmd(m?.logged_at) === todayYmd),
    [allMeals, todayYmd]
  );

  const displayedMeals = React.useMemo(
    () =>
      (allMeals ?? []).filter(
        (m) => mealIsoToLocalYmd(m?.logged_at) === selectedYmd
      ),
    [allMeals, selectedYmd]
  );

  const sumForList = React.useCallback((list: MealLogWithItems[]) => {
    return (list ?? []).reduce(
      (acc, meal) => {
        const mealHidden = Array.isArray(meal?.meal_items)
          ? meal.meal_items.reduce(
              (sum, item) => sum + safeNonNegativeNumber(item?.hidden_kcal, 0),
              0
            )
          : 0;
        return {
          kcal: acc.kcal + safeNonNegativeNumber(meal?.total_kcal, 0),
          protein_g:
            acc.protein_g + safeNonNegativeNumber(meal?.total_protein_g, 0),
          carbs_g: acc.carbs_g + safeNonNegativeNumber(meal?.total_carbs_g, 0),
          fat_g: acc.fat_g + safeNonNegativeNumber(meal?.total_fat_g, 0),
          hidden_kcal: acc.hidden_kcal + mealHidden,
        };
      },
      { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, hidden_kcal: 0 }
    );
  }, []);

  const todayTotals = React.useMemo(
    () => sumForList(todayMeals),
    [sumForList, todayMeals]
  );

  const displayedTotals = React.useMemo(
    () => sumForList(displayedMeals),
    [sumForList, displayedMeals]
  );

  // Evaluasi otomatis Consistency Streak harian secara defensif
  React.useEffect(() => {
    if (!userId || !profile || !mealsLoaded) return;

    const safeDailyKcal = safePositiveNumber(target?.daily_kcal, 2200);
    const result = evaluateStreakProgress({
      currentStreak: safeNonNegativeNumber(profile?.current_streak, 0),
      longestStreak: safeNonNegativeNumber(profile?.longest_streak, 0),
      lastLoggedDate: profile?.last_logged_date ?? null,
      streakHistory: Array.isArray(profile?.streak_history)
        ? profile.streak_history
        : [],
      todayYmd,
      mealsCountToday: todayMeals.length,
      totalKcalToday: todayTotals.kcal,
      targetKcal: safeDailyKcal,
    });

    const prevStreakBeforeUpdate = safeNonNegativeNumber(
      profile?.current_streak,
      0
    );
    const nextStreak = result.current_streak;
    const reachedMonth =
      nextStreak >= 30 && nextStreak % 30 === 0
        ? Math.floor(nextStreak / 30)
        : 0;
    const shouldCelebrateMonth =
      reachedMonth > 0 &&
      reachedMonth > safeNonNegativeNumber(profile?.last_celebrated_month, 0);

    if (!result.didChange && !shouldCelebrateMonth) return;

    const nextCelebratedMonth = shouldCelebrateMonth
      ? reachedMonth
      : safeNonNegativeNumber(profile?.last_celebrated_month, 0);

    const updatedProfile: UserProfileRow = {
      ...profile,
      current_streak: result.current_streak,
      longest_streak: result.longest_streak,
      last_logged_date: result.last_logged_date,
      streak_history: result.streak_history,
      last_celebrated_month: nextCelebratedMonth,
    };

    setProfile(updatedProfile);
    try {
      localStorage.setItem(profileCacheKey, JSON.stringify(updatedProfile));
    } catch {
      // Abaikan error storage
    }

    if (result.didIncrementToday) {
      setStreakCelebration({
        open: true,
        previousStreak: prevStreakBeforeUpdate,
        streakDays: nextStreak,
        isPreview: false,
      });
    } else if (shouldCelebrateMonth) {
      setMilestoneModal({
        open: true,
        monthNumber: reachedMonth,
        streakDays: nextStreak,
        isPreview: false,
      });
    }

    void fetch("/api/profile", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({
        current_streak: result.current_streak,
        longest_streak: result.longest_streak,
        last_logged_date: result.last_logged_date,
        streak_history: result.streak_history,
        last_celebrated_month: nextCelebratedMonth,
      }),
    }).catch(() => undefined);
  }, [
    userId,
    profile,
    mealsLoaded,
    todayYmd,
    todayMeals.length,
    todayTotals.kcal,
    target?.daily_kcal,
    profileCacheKey,
    getAuthHeaders,
  ]);

  const handleDeleteMeal = async (id: string) => {
    const updated = (allMeals ?? []).filter((m) => m?.id !== id);
    setAllMeals(updated);
    if (mealsCacheKey) {
      try {
        localStorage.setItem(mealsCacheKey, JSON.stringify(updated));
      } catch {
        // Abaikan error quota
      }
    }
    await fetch(`/api/meals/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).catch(() => undefined);
  };

  const handleQuickSelectSearchFood = (
    food: TkpiFood,
    method: CookingMethod
  ) => {
    const item = buildCalculatedItem({
      clientId: `search-${Date.now()}`,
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
      items: [item],
      imageUrl: null,
      referenceCalibrated: false,
      referenceObjectType: "tidak_ada",
      source: "manual",
    };

    try {
      sessionStorage.setItem(
        REVIEW_SESSION_STORAGE_KEY,
        JSON.stringify(draft)
      );
    } catch {
      // Abaikan error storage
    }

    router.push("/scan/review");
  };

  const loggedDatesSet = React.useMemo(() => {
    const historyArr = Array.isArray(profile?.streak_history)
      ? profile.streak_history
      : [];
    const s = new Set<string>(historyArr);
    for (const m of allMeals ?? []) {
      const ymd = mealIsoToLocalYmd(m?.logged_at);
      if (ymd) s.add(ymd);
    }
    return s;
  }, [profile?.streak_history, allMeals]);

  const weekStrip = React.useMemo(
    () => buildWeekStrip(todayDateObj, loggedDatesSet),
    [todayDateObj, loggedDatesSet]
  );

  if (!user) {
    return <BentoInlineLoader message="Menyiapkan Dashboard TAKAR..." />;
  }

  const safeDailyKcal = safePositiveNumber(target?.daily_kcal, 2200);
  const safeDailyProtein = safePositiveNumber(target?.daily_protein_g, 135);
  const safeDailyCarbs = safeNonNegativeNumber(target?.daily_carbs_g, 240);
  const safeDailyFat = safePositiveNumber(target?.daily_fat_g, 65);

  const currentStreak = Math.floor(
    safeNonNegativeNumber(profile?.current_streak, 0)
  );
  const longestStreak = Math.floor(
    safeNonNegativeNumber(profile?.longest_streak, 0)
  );
  const streakHistory = Array.isArray(profile?.streak_history)
    ? profile.streak_history
    : [];

  const consumedKcal = Math.round(safeNonNegativeNumber(displayedTotals?.kcal, 0));
  const remainingKcal = Math.round(safeDailyKcal - consumedKcal);
  const kcalPct = Math.min(
    100,
    Math.max(0, Math.round((consumedKcal / Math.max(1, safeDailyKcal)) * 100))
  );
  const proteinPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        (safeNonNegativeNumber(displayedTotals?.protein_g, 0) /
          Math.max(1, safeDailyProtein)) *
          100
      )
    )
  );
  const safeHydrationMl = safeNonNegativeNumber(hydrationMl, 1500);
  const safeHydrationGoalMl = safePositiveNumber(hydrationGoalMl, 2500);
  const glassesLogged = Math.round(safeHydrationMl / GLASS_VOLUME_ML);
  const isSelectedToday = selectedYmd === todayYmd;

  const consumedProtein = roundToOneDecimal(displayedTotals?.protein_g ?? 0);
  const consumedCarbs = roundToOneDecimal(displayedTotals?.carbs_g ?? 0);
  const consumedFat = roundToOneDecimal(displayedTotals?.fat_g ?? 0);
  const proteinKcal = consumedProtein * 4;
  const carbsKcal = consumedCarbs * 4;
  const fatKcal = consumedFat * 9;
  const proteinBarPct = Math.min(100, (proteinKcal / Math.max(1, safeDailyKcal)) * 100);
  const carbsBarPct = Math.min(
    Math.max(0, 100 - proteinBarPct),
    (carbsKcal / Math.max(1, safeDailyKcal)) * 100
  );
  const fatBarPct = Math.min(
    Math.max(0, 100 - proteinBarPct - carbsBarPct),
    (fatKcal / Math.max(1, safeDailyKcal)) * 100
  );
  const totalGlassesGoal = Math.max(
    4,
    Math.min(12, Math.round(safeHydrationGoalMl / GLASS_VOLUME_ML))
  );
  const filledGlasses = Math.min(totalGlassesGoal, glassesLogged);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-28 transition-colors duration-200">
      {/* ====================================================================
          1. HEADER — Quiet context bar (56px, 4px grid, no generic greeting)
          ==================================================================== */}
      <header className="flex items-center justify-between px-4 pb-3 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.5rem))]">
        <div className="min-w-0">
          <h1 className="truncate text-[20px] font-medium leading-tight tracking-[-0.015em] text-ink">
            {isSelectedToday ? "Hari ini" : selectedYmd}
          </h1>
          <p className="mt-0.5 font-mono text-[12px] leading-4 text-[var(--color-ink-muted)] tabular-nums">
            {headerDateLabel} · target {safeDailyKcal.toLocaleString("id-ID")} kkal
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchDrawerOpen(true)}
            aria-label="Cari makanan di katalog TKPI"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-hairline bg-surface text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
            }
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-hairline bg-surface text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]"
          >
            {theme === "dark" ? (
              <Sun className="h-[18px] w-[18px]" strokeWidth={1.5} />
            ) : (
              <Moon className="h-[18px] w-[18px]" strokeWidth={1.5} />
            )}
          </button>

          <Link
            href="/profil"
            prefetch={true}
            aria-label="Buka profil pengguna"
            className="shrink-0 rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]"
          >
            <UserAvatar
              name={displayName}
              avatarUrl={liveAvatarUrl}
              avatarPreset={liveAvatarPreset}
              sizeClass="h-9 w-9 rounded-[10px]"
              textClass="text-[12px]"
            />
          </Link>
        </div>
      </header>

      <main className="space-y-4 px-4 pt-1">
        {/* ==================================================================
            2. WEEKLY DATE STRIP — Precision calibration calendar (4px grid)
            ================================================================== */}
        <section aria-label="Pilih tanggal mingguan">
          <div className="grid grid-cols-7 gap-2">
            {weekStrip.map((day) => {
              const isSelected = day.ymd === selectedYmd;

              return (
                <button
                  key={day.ymd}
                  type="button"
                  onClick={() => setSelectedYmd(day.ymd)}
                  aria-pressed={isSelected}
                  className={[
                    "flex h-14 flex-col items-center justify-center rounded-[12px] border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]",
                    isSelected
                      ? "border-transparent bg-ink text-canvas"
                      : "border-hairline bg-surface text-ink hover:bg-subtle",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "text-[11px] font-normal leading-none",
                      isSelected
                        ? "text-canvas/75"
                        : "text-[var(--color-ink-muted)]",
                    ].join(" ")}
                  >
                    {day.dayShort}
                  </span>
                  <span className="mt-1 font-mono text-[14px] font-medium leading-none tabular-nums">
                    {day.dayNumber}
                  </span>
                  <span
                    aria-hidden="true"
                    className={[
                      "mt-1.5 h-1 w-1 rounded-full",
                      day.hasStar
                        ? isSelected
                          ? "bg-canvas"
                          : "bg-[var(--color-accent)]"
                        : "bg-transparent",
                    ].join(" ")}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* ==================================================================
            3. MOMENT 1 — HERO CALIBRATION INSTRUMENT (Calories + Macro Ruler)
            ================================================================== */}
        <section className="rounded-[16px] border border-hairline bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-normal text-ink-secondary">
              Asupan harian
            </span>

            <StreakBadgeDrawer
              currentStreak={currentStreak}
              longestStreak={longestStreak}
              streakHistory={streakHistory}
              compactPillLabel={`${currentStreak} hari`}
              onPreviewStreakTier={(previewDays, previousDays) =>
                setStreakCelebration({
                  open: true,
                  previousStreak: previousDays,
                  streakDays: previewDays,
                  isPreview: true,
                })
              }
              onPreviewMonthlyMilestone={() =>
                setMilestoneModal({
                  open: true,
                  monthNumber: Math.max(1, Math.floor(currentStreak / 30) || 1),
                  streakDays: Math.max(30, currentStreak),
                  isPreview: true,
                })
              }
            />
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-[32px] font-medium leading-none tracking-[-0.02em] text-ink tabular-nums">
              {consumedKcal.toLocaleString("id-ID")}
            </span>
            <span className="font-mono text-[14px] font-normal text-[var(--color-ink-muted)] tabular-nums">
              / {safeDailyKcal.toLocaleString("id-ID")} kkal
            </span>
          </div>

          <p className="mt-2 text-[13px] font-normal text-ink-secondary tabular-nums">
            {remainingKcal >= 0
              ? `Sisa ${remainingKcal.toLocaleString("id-ID")} kkal`
              : `Lewat ${Math.abs(remainingKcal).toLocaleString("id-ID")} kkal`}{" "}
            · {kcalPct}% dari target
          </p>

          {/* Signature Detail: Precision Calibration Scale Bar + Ruler Ticks */}
          <div className="mt-4">
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-[6px] bg-subtle"
              role="progressbar"
              aria-valuenow={kcalPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Persentase asupan kalori harian"
            >
              {proteinBarPct > 0 && (
                <div
                  className="h-full bg-[var(--color-accent)] transition-[width] duration-300"
                  style={{ width: `${proteinBarPct}%` }}
                />
              )}
              {carbsBarPct > 0 && (
                <div
                  className="h-full bg-[#D97706] transition-[width] duration-300 dark:bg-[#F59E0B]"
                  style={{ width: `${carbsBarPct}%` }}
                />
              )}
              {fatBarPct > 0 && (
                <div
                  className="h-full bg-[#16A34A] transition-[width] duration-300 dark:bg-[#4CC38A]"
                  style={{ width: `${fatBarPct}%` }}
                />
              )}
            </div>

            {/* Calibration Tick Marks (0% - 25% - 50% - 75% - 100%) */}
            <div
              aria-hidden="true"
              className="mt-1.5 flex items-start justify-between px-0.5 font-mono text-[10px] text-[var(--color-ink-muted)] tabular-nums"
            >
              {[0, 25, 50, 75, 100].map((mark) => (
                <div key={mark} className="flex flex-col items-center gap-0.5">
                  <span className="h-1.5 w-px bg-hairline" />
                  <span>{mark}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* 3-Column Macro Breakdown (aligned numbers, quiet dividers) */}
          <Link
            href="/makan"
            className="mt-4 grid grid-cols-3 gap-3 border-t border-hairline pt-4 transition-colors duration-150 hover:opacity-90"
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" />
                <span className="text-[12px] font-normal text-ink-secondary">
                  Protein
                </span>
              </div>
              <p className="mt-1 font-mono text-[13px] font-medium text-ink tabular-nums">
                {consumedProtein}
                <span className="text-[12px] font-normal text-[var(--color-ink-muted)]">
                  /{safeDailyProtein} g
                </span>
              </p>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="h-full rounded-full bg-[var(--color-accent)]"
                  style={{ width: `${proteinPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" />
                <span className="text-[12px] font-normal text-ink-secondary">
                  Karbo
                </span>
              </div>
              <p className="mt-1 font-mono text-[13px] font-medium text-ink tabular-nums">
                {consumedCarbs}
                <span className="text-[12px] font-normal text-[var(--color-ink-muted)]">
                  /{safeDailyCarbs} g
                </span>
              </p>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="h-full rounded-full bg-[#D97706] dark:bg-[#F59E0B]"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((consumedCarbs / Math.max(1, safeDailyCarbs)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] dark:bg-[#4CC38A]" />
                <span className="text-[12px] font-normal text-ink-secondary">
                  Lemak
                </span>
              </div>
              <p className="mt-1 font-mono text-[13px] font-medium text-ink tabular-nums">
                {consumedFat}
                <span className="text-[12px] font-normal text-[var(--color-ink-muted)]">
                  /{safeDailyFat} g
                </span>
              </p>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="h-full rounded-full bg-[#16A34A] dark:bg-[#4CC38A]"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((consumedFat / Math.max(1, safeDailyFat)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          </Link>
        </section>

        {/* ==================================================================
            4. PRIMARY & SECONDARY ACTION ROW (1 Primary + 1 Secondary)
            ================================================================== */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            href="/makan"
            className="flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[var(--color-accent)] px-4 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            <span>Catat makanan</span>
          </Link>

          <Link
            href="/scan"
            className="flex h-10 items-center justify-center gap-2 rounded-[10px] border border-hairline bg-surface px-4 text-[14px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]"
          >
            <Camera className="h-4 w-4 text-ink-secondary" strokeWidth={1.5} />
            <span>Scan piring</span>
          </Link>
        </section>

        {/* ==================================================================
            5. MOMENT 2 — TACTILE HYDRATION SCALE (250 ml segments)
            ================================================================== */}
        <section
          className={[
            "rounded-[16px] border border-hairline bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 dark:shadow-none",
            hydrationPulse ? "border-[var(--color-accent)]" : "",
          ].join(" ")}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[13px] font-normal text-ink-secondary">
                Hidrasi
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-[20px] font-medium leading-none text-ink tabular-nums">
                  {formatLiters(safeHydrationMl).replace(".", ",")} L
                </span>
                <span className="font-mono text-[12px] text-[var(--color-ink-muted)] tabular-nums">
                  / {formatLiters(safeHydrationGoalMl).replace(".", ",")} L
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {safeHydrationMl > 0 && (
                <button
                  type="button"
                  onClick={() => handleAddWater(-GLASS_VOLUME_ML)}
                  aria-label="Kurangi 250 ml air"
                  title="Kurangi 250 ml"
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-canvas text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink active:scale-[0.98]"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleAddWater(GLASS_VOLUME_ML)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-hairline bg-subtle px-3 font-mono text-[12px] font-medium text-ink transition-colors duration-150 hover:border-[var(--color-accent)] active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>250 ml</span>
              </button>
            </div>
          </div>

          {/* 10-Glass Graduation Segments */}
          <div
            className="mt-4 grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${totalGlassesGoal}, minmax(0, 1fr))`,
            }}
            aria-label={`${glassesLogged} dari ${totalGlassesGoal} gelas tercatat`}
          >
            {Array.from({ length: totalGlassesGoal }).map((_, idx) => {
              const filled = idx < filledGlasses;
              return (
                <span
                  key={idx}
                  className={[
                    "h-2.5 rounded-[4px] transition-colors duration-150",
                    filled
                      ? "bg-[#3B82F6] dark:bg-[#60A5FA]"
                      : "bg-subtle",
                  ].join(" ")}
                />
              );
            })}
          </div>

          <p className="mt-2 font-mono text-[11px] text-[var(--color-ink-muted)] tabular-nums">
            {glassesLogged} dari {totalGlassesGoal} gelas · 250 ml per gelas
          </p>
        </section>

        {/* ==================================================================
            6. QUIET TAKA AI CONSULTATION ROW (No stock robot, calm chrome)
            ================================================================== */}
        <Link
          href="/taka-ai"
          prefetch={true}
          className="flex items-center justify-between gap-3 rounded-[16px] border border-hairline bg-surface p-4 transition-colors duration-150 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
              <MessageSquare className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-medium leading-snug text-ink">
                Konsultasi TAKA AI
              </p>
              <p className="truncate text-[12px] font-normal text-ink-secondary">
                Saran menu TKPI sesuai sisa makromu
              </p>
            </div>
          </div>
          <ArrowRight
            className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)]"
            strokeWidth={1.5}
          />
        </Link>

        {/* Pintasan Kalibrasi Tubuh bila onboarding belum selesai */}
        {profile && !profile.onboarding_completed && (
          <Link
            href="/profile"
            className="flex items-center justify-between gap-3 rounded-[16px] border border-hairline bg-surface p-4 transition-colors duration-150 hover:bg-subtle active:scale-[0.98]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-subtle text-ink-secondary">
                <SlidersHorizontal
                  className="h-[18px] w-[18px]"
                  strokeWidth={1.5}
                />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-medium leading-snug text-ink">
                  Kalibrasi profil tubuh
                </p>
                <p className="truncate text-[12px] font-normal text-ink-secondary">
                  Sesuaikan berat, tinggi, dan target TDEE
                </p>
              </div>
            </div>
            <span className="shrink-0 text-[13px] font-medium text-[var(--color-accent)]">
              Atur
            </span>
          </Link>
        )}

        {/* ==================================================================
            7. MEAL LOG TIMELINE (Catatan makan)
            ================================================================== */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[15px] font-medium text-ink">
                Catatan makan
              </h2>
              <span className="font-mono text-[12px] text-[var(--color-ink-muted)] tabular-nums">
                {displayedMeals.length}
              </span>
            </div>

            <Link
              href="/makan"
              className="text-[13px] font-medium text-[var(--color-accent)] transition-opacity duration-150 hover:opacity-80"
            >
              Tambah menu
            </Link>
          </div>

          {displayedMeals.length > 0 ? (
            <MealTimelineList
              meals={displayedMeals}
              onDeleteMeal={(id) => void handleDeleteMeal(id)}
            />
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-[16px] border border-hairline bg-surface p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-subtle text-ink-secondary">
                  <Utensils className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-ink">
                    Belum ada catatan makan
                  </p>
                  <p className="text-[12px] font-normal text-ink-secondary">
                    Pilih dari katalog TKPI atau pindai piring
                  </p>
                </div>
              </div>

              <Link
                href="/makan"
                className="shrink-0 rounded-[8px] border border-hairline bg-subtle px-3 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:border-[var(--color-accent)] active:scale-[0.98]"
              >
                Catat
              </Link>
            </div>
          )}
        </section>
      </main>

      {/* Lazy-Loaded Modals (Hanya di-mount saat dibutuhkan agar initial load cepat) */}
      {searchDrawerOpen && (
        <ManualFoodDrawer
          open={searchDrawerOpen}
          onClose={() => setSearchDrawerOpen(false)}
          onAddFood={handleQuickSelectSearchFood}
        />
      )}

      {streakCelebration.open && (
        <StreakCelebrationModal
          open={streakCelebration.open}
          previousStreak={streakCelebration.previousStreak}
          streakDays={streakCelebration.streakDays}
          streakHistory={streakHistory}
          userName={displayName}
          isPreview={streakCelebration.isPreview}
          onClose={() =>
            setStreakCelebration((prev) => ({ ...prev, open: false }))
          }
        />
      )}

      {milestoneModal.open && (
        <MonthlyMilestoneModal
          open={milestoneModal.open}
          monthNumber={milestoneModal.monthNumber}
          streakDays={milestoneModal.streakDays}
          goalProgram={profile?.goal_program ?? "rekomposisi"}
          avgProteinG={roundToOneDecimal(
            displayedTotals?.protein_g || safeDailyProtein
          )}
          userName={displayName}
          isPreview={milestoneModal.isPreview}
          onClose={() => setMilestoneModal((prev) => ({ ...prev, open: false }))}
        />
      )}
    </div>
  );
}
