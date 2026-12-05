"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  Droplets,
  Moon,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  Star,
  Sun,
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

  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-32 transition-colors duration-200">
      {/* ====================================================================
          1. HEADER: Avatar Inisial Lavender + Sapaan Tengah + Theme & Search
          ==================================================================== */}
      <header className="flex items-center justify-between px-5 pb-3 pt-[max(1.35rem,calc(env(safe-area-inset-top)+0.6rem))]">
        <Link
          href="/profil"
          prefetch={true}
          aria-label="Buka halaman profil pengguna"
          className="shrink-0 rounded-full shadow-soft transition-transform duration-200 hover:scale-105 active:scale-95"
        >
          <UserAvatar
            name={displayName}
            avatarUrl={liveAvatarUrl}
            avatarPreset={liveAvatarPreset}
            sizeClass="h-[42px] w-[42px]"
            textClass="text-[14px]"
          />
        </Link>

        <div className="min-w-0 px-2 text-center">
          <h1 className="truncate text-[18px] font-extrabold tracking-[-0.03em] text-ink">
            Hello, {displayName}
          </h1>
          <p className="text-[12px] font-medium text-ink-secondary">
            Today, {headerDateLabel}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Aktifkan Light Mode" : "Aktifkan Dark Mode"
            }
            className="flex h-[42px] w-[42px] items-center justify-center rounded-full border border-hairline bg-surface text-ink transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            {theme === "dark" ? (
              <Sun className="h-[18px] w-[18px] text-bento-yellow" strokeWidth={2} />
            ) : (
              <Moon className="h-[17px] w-[17px]" strokeWidth={2} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSearchDrawerOpen(true)}
            aria-label="Cari makanan di katalog TKPI"
            className="flex h-[42px] w-[42px] items-center justify-center rounded-full border border-hairline bg-surface text-ink transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <Search className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </button>
        </div>
      </header>

      <main className="space-y-5 px-5 pt-2">
        {/* ==================================================================
            2. HERO CARD LAVENDER (#B8A4FF) + 3D FITNESS OVERLAPPING
            ================================================================== */}
        <section className="group relative overflow-visible rounded-[28px] bg-bento-lavender p-5 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-102">
          <div className="relative z-10 max-w-[66%]">
            <span className="inline-flex items-center rounded-full bg-white/60 px-3 py-1 text-[11px] font-bold tracking-tight text-[#111111]">
              Kalori Harian
            </span>

            <h2 className="mt-2.5 text-[23px] font-extrabold leading-tight tracking-[-0.03em] tabular-nums text-[#111111]">
              {consumedKcal.toLocaleString("en-US")} /{" "}
              {safeDailyKcal.toLocaleString("en-US")} kcal
            </h2>

            <p className="mt-1 text-[12px] font-semibold text-[#251F42]">
              {remainingKcal >= 0
                ? `${remainingKcal.toLocaleString("id-ID")} kkal tersisa`
                : `Lewat ${Math.abs(remainingKcal).toLocaleString("id-ID")} kkal`}{" "}
              • {kcalPct}% tercapai
            </p>

            {/* Progress Bar */}
            <div className="mt-3 h-2.5 w-full max-w-[206px] overflow-hidden rounded-full bg-white/45">
              <div
                className="h-full rounded-full bg-[#111111] transition-all duration-500 ease-out"
                style={{ width: `${Math.max(kcalPct, consumedKcal > 0 ? 6 : 0)}%` }}
              />
            </div>

            {/* Macro Pills (P, C, F) + Streak Pill */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <span
                title={`Protein: ${roundToOneDecimal(displayedTotals?.protein_g ?? 0)}g`}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-bento-yellow text-[11px] font-extrabold text-[#111111]"
              >
                P
              </span>
              <span
                title={`Karbohidrat: ${roundToOneDecimal(displayedTotals?.carbs_g ?? 0)}g`}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-bento-blue text-[11px] font-extrabold text-[#111111]"
              >
                C
              </span>
              <span
                title={`Lemak: ${roundToOneDecimal(displayedTotals?.fat_g ?? 0)}g`}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-bento-mint text-[11px] font-extrabold text-[#111111]"
              >
                F
              </span>

              <StreakBadgeDrawer
                currentStreak={currentStreak}
                longestStreak={longestStreak}
                streakHistory={streakHistory}
                compactPillLabel={`+${currentStreak}d Streak`}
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
          </div>

          <img
            src="/assets/3d/fitness.png"
            alt=""
            aria-hidden="true"
            decoding="async"
            className="bento-3d-shadow pointer-events-none absolute -right-3.5 top-3 z-20 h-[138px] w-[148px] select-none object-contain transition-transform duration-300 group-hover:scale-105"
          />
        </section>

        {/* ==================================================================
            3. HORIZONTAL DATE STRIP (Sun - Sat Kontras Terbalik)
            ================================================================== */}
        <section aria-label="Pilih tanggal mingguan">
          <div className="grid grid-cols-7 gap-1.5">
            {weekStrip.map((day) => {
              const isSelected = day.ymd === selectedYmd;

              return (
                <button
                  key={day.ymd}
                  type="button"
                  onClick={() => setSelectedYmd(day.ymd)}
                  aria-pressed={isSelected}
                  className={[
                    "flex h-[74px] flex-col items-center justify-center rounded-full border transition-all duration-200",
                    isSelected
                      ? "scale-[1.03] border-[#111111] bg-[#111111] text-white shadow-md dark:border-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#111111]"
                      : "border-hairline bg-canvas text-ink hover:scale-102 hover:bg-surface",
                  ].join(" ")}
                >
                  <div className="mb-1 flex h-3.5 items-center justify-center">
                    {day.hasStar || isSelected ? (
                      <Star
                        className={[
                          "h-2.5 w-2.5 fill-current",
                          isSelected
                            ? "text-bento-yellow dark:text-[#111111]"
                            : "text-ink",
                        ].join(" ")}
                        strokeWidth={2}
                      />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-hairline" />
                    )}
                  </div>
                  <span
                    className={[
                      "text-[11px] font-semibold leading-none",
                      isSelected ? "opacity-80" : "text-ink-secondary",
                    ].join(" ")}
                  >
                    {day.dayShort}
                  </span>
                  <span className="mt-1 text-[13px] font-extrabold leading-none tabular-nums">
                    {day.dayNumber}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ==================================================================
            4. SECTION "TODAY'S PLAN" — BENTO GRID 2 KOLOM ASIMETRIS
            ================================================================== */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-extrabold tracking-[-0.03em] text-ink">
              {isSelectedToday ? "Today's Plan" : `Plan • ${selectedYmd}`}
            </h2>

            <Link
              href="/scan"
              className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[11.5px] font-bold text-ink transition-transform duration-200 hover:scale-105 active:scale-95"
            >
              <Camera className="h-3.5 w-3.5" strokeWidth={2.1} />
              <span>Scan Kamera</span>
            </Link>
          </div>

          <div className="grid grid-cols-[1.12fr_0.88fr] gap-3.5">
            {/* KIRI: Kartu Tinggi Warm Yellow (#FFC145) — Makronutrisi */}
            <Link
              href="/makan"
              className="group relative flex min-h-[278px] flex-col justify-between overflow-visible rounded-[28px] bg-bento-yellow p-[18px] text-[#111111] shadow-bento transition-transform duration-200 hover:scale-102"
            >
              <div className="relative z-10">
                <span className="inline-flex rounded-full bg-white/60 px-2.5 py-1 text-[11px] font-bold tracking-tight text-[#111111]">
                  Makronutrisi
                </span>

                <h3 className="mt-2.5 text-[19px] font-extrabold leading-tight tracking-[-0.03em] text-[#111111]">
                  Macro Target
                </h3>

                <div className="mt-3 space-y-1.5 text-[12px] tabular-nums">
                  <div className="flex items-center justify-between pr-2 font-bold text-[#111111]">
                    <span>Protein</span>
                    <span>
                      {roundToOneDecimal(displayedTotals?.protein_g ?? 0)} /{" "}
                      {safeDailyProtein}g
                    </span>
                  </div>
                  <div className="flex items-center justify-between pr-2 font-semibold text-[#111111]/85">
                    <span>Karbo</span>
                    <span>
                      {roundToOneDecimal(displayedTotals?.carbs_g ?? 0)} /{" "}
                      {safeDailyCarbs}g
                    </span>
                  </div>
                  <div className="flex items-center justify-between pr-2 font-semibold text-[#111111]/85">
                    <span>Lemak</span>
                    <span>
                      {roundToOneDecimal(displayedTotals?.fat_g ?? 0)} /{" "}
                      {safeDailyFat}g
                    </span>
                  </div>
                </div>
              </div>

              {/* 3D Mangkuk Makanan Overlapping di Kanan Bawah */}
              <img
                src="/assets/3d/food-bowl.png"
                alt=""
                aria-hidden="true"
                decoding="async"
                className="bento-3d-shadow pointer-events-none absolute -right-3.5 bottom-[46px] z-20 h-[76px] w-[118px] select-none object-contain transition-transform duration-300 group-hover:scale-105"
              />

              {/* Footer Persentase Target Protein */}
              <div className="relative z-10 mt-auto flex items-center gap-2 pt-16">
                <img
                  src="/assets/takar-logo.png"
                  alt="TAKAR"
                  className="h-[30px] w-[30px] shrink-0 rounded-lg object-contain shadow-sm"
                />
                <div className="min-w-0 leading-tight">
                  <span className="block text-[10px] font-semibold text-[#111111]/65">
                    Target Protein
                  </span>
                  <span className="block text-[12px] font-extrabold tabular-nums text-[#111111]">
                    {proteinPct}% Tercapai
                  </span>
                </div>
              </div>
            </Link>

            {/* KANAN: 2 Kartu Bertumpuk (Sky Blue Hydration & Soft Pink TAKA AI) */}
            <div className="flex flex-col gap-3.5">
              {/* KANAN ATAS: Sky Blue (#93C5FD) — Daily Hydration Tracker */}
              <div
                className={[
                  "group relative flex min-h-[180px] flex-col justify-between overflow-visible rounded-[28px] bg-bento-blue p-4 text-[#111111] shadow-bento transition-transform duration-200",
                  hydrationPulse ? "scale-[1.03]" : "hover:scale-102",
                ].join(" ")}
              >
                <div className="relative z-10 max-w-[74%]">
                  <span className="inline-flex rounded-full bg-white/60 px-2.5 py-1 text-[10px] font-bold tracking-tight text-[#111111]">
                    Hydration
                  </span>

                  <p className="mt-2.5 text-[17.5px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums text-[#111111]">
                    {formatLiters(safeHydrationMl)}L /{" "}
                    {formatLiters(safeHydrationGoalMl)}L
                  </p>

                  <p className="mt-1 text-[11px] font-semibold leading-snug text-[#111111]/80">
                    {glassesLogged} Gelas Tercatat
                  </p>
                  <p className="text-[11px] font-medium text-[#111111]/65">
                    Daily Hydration
                  </p>
                </div>

                {/* Tombol Cepat +250ml & Reset Kecil */}
                <div className="relative z-10 mt-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddWater(GLASS_VOLUME_ML)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-extrabold text-[#111111] shadow-sm transition-transform hover:bg-white active:scale-95"
                  >
                    <Plus className="h-3 w-3" strokeWidth={2.5} />
                    <span>250ml</span>
                  </button>
                  {safeHydrationMl > 0 && (
                    <button
                      type="button"
                      onClick={() => handleAddWater(-GLASS_VOLUME_ML)}
                      aria-label="Kurangi 1 gelas air"
                      title="Kurangi 250ml"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/45 text-[#111111]/75 transition-colors hover:bg-white/75 active:scale-95"
                    >
                      <RotateCcw className="h-3 w-3" strokeWidth={2.2} />
                    </button>
                  )}
                </div>

                {/* 3D Botol Minum Biru Overlapping di Kanan Atas */}
                <img
                  src="/assets/3d/water-bottle.png"
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="bento-3d-shadow pointer-events-none absolute -right-3 -top-2.5 z-20 h-[96px] w-[62px] select-none object-contain transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105"
                />
              </div>

              {/* KANAN BAWAH: Soft Pink (#FF85B3) — TAKA AI */}
              <Link
                href="/taka-ai"
                prefetch={true}
                className="group relative flex min-h-[84px] flex-col justify-between overflow-visible rounded-[28px] bg-bento-pink p-3.5 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-102"
              >
                <span className="relative z-10 text-[13px] font-extrabold tracking-[-0.02em] text-[#111111]">
                  TAKA AI
                </span>

                <div className="relative z-10 mt-2">
                  <span className="inline-flex items-center rounded-full bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-white transition-transform group-hover:translate-x-0.5">
                    Chat →
                  </span>
                </div>

                {/* 3D Robot AI Imut Overlapping di Kanan */}
                <img
                  src="/assets/3d/robot-ai.png"
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="bento-3d-shadow pointer-events-none absolute -right-2.5 -top-3 z-20 h-[82px] w-[64px] select-none object-contain transition-transform duration-300 group-hover:scale-105"
                />
              </Link>
            </div>
          </div>
        </section>

        {/* Pintasan Non-Blocking ke Kalibrasi Tubuh bila user baru pertama kali masuk */}
        {profile && !profile.onboarding_completed && (
          <Link
            href="/profile"
            className="flex items-center justify-between gap-3 rounded-3xl border border-hairline bg-surface px-4 py-3 transition-transform duration-200 hover:scale-[1.01]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bento-lavender text-[#111111]">
                <ScanLine className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <div>
                <p className="text-[12.5px] font-extrabold text-ink">
                  Sesuaikan Profil Tubuh &amp; TDEE
                </p>
                <p className="text-[11px] font-medium text-ink-secondary">
                  Kalibrasi BB, TB, dan target program makanmu kapan saja
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-bento-yellow px-3 py-1 text-[11px] font-extrabold text-[#111111]">
              Kalibrasi →
            </span>
          </Link>
        )}

        {/* ==================================================================
            5. TIMELINE LOG MAKAN HARI TERPILIH
            ================================================================== */}
        {displayedMeals.length > 0 ? (
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold tracking-[-0.02em] text-ink">
                Log Makan ({displayedMeals.length})
              </h2>
              <Link
                href="/makan"
                className="rounded-full bg-bento-lavender/35 px-3 py-1 text-[11.5px] font-bold text-ink transition-colors hover:bg-bento-lavender/55"
              >
                + Tambah Menu
              </Link>
            </div>

            <MealTimelineList
              meals={displayedMeals}
              onDeleteMeal={(id) => void handleDeleteMeal(id)}
            />
          </section>
        ) : (
          <section className="flex items-center justify-between gap-3 rounded-3xl border border-hairline bg-surface px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-bento-mint/35 text-ink">
                <Droplets className="h-5 w-5" strokeWidth={2} />
              </span>
              <div>
                <p className="text-[13px] font-extrabold text-ink">
                  Belum ada catatan makan
                </p>
                <p className="text-[11.5px] font-medium text-ink-secondary">
                  Pilih menu dari Katalog TKPI atau scan piringmu
                </p>
              </div>
            </div>
            <Link
              href="/makan"
              className="shrink-0 rounded-full bg-[#111111] px-3.5 py-2 text-[11.5px] font-extrabold text-white transition-transform hover:scale-105 active:scale-95 dark:bg-white dark:text-[#111111]"
            >
              + Log Makan
            </Link>
          </section>
        )}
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
