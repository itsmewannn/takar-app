"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Check,
  Edit3,
  Loader2,
  LogOut,
  Moon,
  ScanLine,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BentoInlineLoader } from "@/components/SplashScreen";
import { useThemeMode } from "@/components/ThemeProvider";
import {
  AVATAR_3D_PRESETS,
  AVATAR_PASTEL_PRESETS,
  compressAvatarFileToDataUrl,
  UserAvatar,
} from "@/components/UserAvatar";
import {
  buildDefaultUserProfile,
  calculateBodyMetricsAndTargets,
} from "@/lib/body-profile-engine";
import {
  formatLiters,
  readHydrationGoalMl,
  saveHydrationGoalMl,
} from "@/lib/hydration-storage";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  GenderType,
  GoalProgramType,
  UserProfileRow,
  UserTargetRow,
} from "@/types/database.types";

function getBmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Kurus";
  if (bmi < 25) return "Ideal";
  if (bmi < 30) return "Berlebih";
  return "Obesitas";
}

const GOAL_LABELS = {
  rekomposisi: "Rekomposisi",
  cutting: "Cutting",
  bulking: "Bulking",
} as const;

export default function UserProfileBentoPage() {
  const { user, getAuthHeaders, signOut, updateUserProfileLive } = useAuth();
  const { theme, toggleTheme } = useThemeMode();

  const [profile, setProfile] = React.useState<UserProfileRow | null>(null);
  const [target, setTarget] = React.useState({
    daily_kcal: 2200,
    daily_protein_g: 135,
    daily_carbs_g: 220,
    daily_fat_g: 60,
  });
  const [hydrationGoalMl, setHydrationGoalMl] = React.useState(2500);

  // Modal Custom Profil Lengkap
  const [customModalOpen, setCustomModalOpen] = React.useState(false);
  const [draftFullName, setDraftFullName] = React.useState("");
  const [draftUsername, setDraftUsername] = React.useState("");
  const [draftBio, setDraftBio] = React.useState("");
  const [draftAvatarUrl, setDraftAvatarUrl] = React.useState<string | null>(
    null
  );
  const [draftAvatarPreset, setDraftAvatarPreset] =
    React.useState<string>("pastel:lavender");
  const [draftGender, setDraftGender] = React.useState<GenderType>("pria");
  const [draftAge, setDraftAge] = React.useState("25");
  const [draftWeight, setDraftWeight] = React.useState("68");
  const [draftHeight, setDraftHeight] = React.useState("170");
  const [draftGoal, setDraftGoal] =
    React.useState<GoalProgramType>("rekomposisi");

  // Inline / Shared Target Drafts
  const [editingTarget, setEditingTarget] = React.useState(false);
  const [draftKcal, setDraftKcal] = React.useState("2200");
  const [draftProt, setDraftProt] = React.useState("135");
  const [draftCarbs, setDraftCarbs] = React.useState("220");
  const [draftFat, setDraftFat] = React.useState("60");
  const [draftWaterMl, setDraftWaterMl] = React.useState("2500");
  const [savingCustomProfile, setSavingCustomProfile] = React.useState(false);
  const [savingTarget, setSavingTarget] = React.useState(false);

  const [passwordModalOpen, setPasswordModalOpen] = React.useState(false);
  const [newPassword, setNewPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = React.useState(true);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const fetchedForUserRef = React.useRef<string>("");

  const userId = user?.id ?? "";
  const profileCacheKey = userId ? `takar_profile_v2_${userId}` : "";
  const targetCacheKey = userId ? `takar_target_v2_${userId}` : "";

  const showToast = React.useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const populateDrafts = React.useCallback(
    (
      prof: Partial<UserProfileRow> | null,
      targ: {
        daily_kcal: number;
        daily_protein_g: number;
        daily_carbs_g: number;
        daily_fat_g: number;
      },
      waterMl: number
    ) => {
      setDraftFullName(prof?.display_name || user?.name || "");
      setDraftUsername(prof?.username ?? user?.username ?? "");
      setDraftBio(prof?.bio ?? user?.bio ?? "");
      setDraftAvatarUrl(prof?.avatar_url ?? user?.avatarUrl ?? null);
      setDraftAvatarPreset(
        prof?.avatar_preset || user?.avatarPreset || "pastel:lavender"
      );
      setDraftGender(prof?.gender === "wanita" ? "wanita" : "pria");
      setDraftAge(String(Number(prof?.age) || 25));
      setDraftWeight(String(Number(prof?.weight_kg) || 68));
      setDraftHeight(String(Number(prof?.height_cm) || 170));
      setDraftGoal(
        prof?.goal_program === "cutting" ||
          prof?.goal_program === "bulking" ||
          prof?.goal_program === "rekomposisi"
          ? prof.goal_program
          : "rekomposisi"
      );
      setDraftKcal(String(targ.daily_kcal));
      setDraftProt(String(targ.daily_protein_g));
      setDraftCarbs(String(targ.daily_carbs_g));
      setDraftFat(String(targ.daily_fat_g));
      setDraftWaterMl(String(waterMl));
    },
    [user?.name, user?.username, user?.bio, user?.avatarUrl, user?.avatarPreset]
  );

  React.useEffect(() => {
    if (!userId || fetchedForUserRef.current === userId) return;
    fetchedForUserRef.current = userId;

    const waterGoal = readHydrationGoalMl(userId);
    setHydrationGoalMl(waterGoal);
    setDraftWaterMl(String(waterGoal));

    let initialProf: UserProfileRow = buildDefaultUserProfile(userId, user?.name);
    let initialTarg = {
      daily_kcal: 2200,
      daily_protein_g: 135,
      daily_carbs_g: 220,
      daily_fat_g: 60,
    };

    try {
      const cachedProfile = localStorage.getItem(profileCacheKey);
      if (cachedProfile) {
        initialProf = {
          ...initialProf,
          ...(JSON.parse(cachedProfile) as Partial<UserProfileRow>),
        };
      }
      setProfile(initialProf);

      const cachedTarget = localStorage.getItem(targetCacheKey);
      if (cachedTarget) {
        const t = JSON.parse(cachedTarget) as UserTargetRow;
        initialTarg = {
          daily_kcal: Number(t.daily_kcal || 2200),
          daily_protein_g: Number(t.daily_protein_g || 135),
          daily_carbs_g: Number(t.daily_carbs_g || 220),
          daily_fat_g: Number(t.daily_fat_g || 60),
        };
        setTarget(initialTarg);
      }
    } catch {
      setProfile(initialProf);
    }

    populateDrafts(initialProf, initialTarg, waterGoal);

    let active = true;
    const headers = getAuthHeaders();

    Promise.all([
      fetch("/api/profile", { headers }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/targets", { headers }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(
        ([profRes, targRes]: [
          { profile?: UserProfileRow; source?: string } | null,
          { target?: UserTargetRow; source?: string } | null,
        ]) => {
          if (!active) return;
          let latestProf = initialProf;
          let latestTarg = initialTarg;

          if (profRes?.profile && profRes.source === "supabase") {
            latestProf = {
              ...initialProf,
              ...profRes.profile,
              username: profRes.profile.username ?? initialProf.username ?? null,
              bio: profRes.profile.bio ?? initialProf.bio ?? null,
              avatar_url:
                profRes.profile.avatar_url ?? initialProf.avatar_url ?? null,
              avatar_preset:
                profRes.profile.avatar_preset ??
                initialProf.avatar_preset ??
                null,
            };
            setProfile(latestProf);
            try {
              localStorage.setItem(profileCacheKey, JSON.stringify(latestProf));
            } catch {
              // Abaikan error storage
            }
          }

          if (targRes?.target && targRes.source === "supabase") {
            latestTarg = {
              daily_kcal: Number(targRes.target.daily_kcal) || 2200,
              daily_protein_g: Number(targRes.target.daily_protein_g) || 135,
              daily_carbs_g: Number(targRes.target.daily_carbs_g) || 220,
              daily_fat_g: Number(targRes.target.daily_fat_g) || 60,
            };
            setTarget(latestTarg);
          }

          populateDrafts(latestProf, latestTarg, waterGoal);
        }
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [
    userId,
    user?.name,
    profileCacheKey,
    targetCacheKey,
    getAuthHeaders,
    populateDrafts,
  ]);

  const handleOpenCustomModal = () => {
    populateDrafts(profile, target, hydrationGoalMl);
    setCustomModalOpen(true);
  };

  const handleAvatarFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      setDraftAvatarUrl(dataUrl);
    } catch {
      showToast("Gagal memproses gambar avatar. Pilih file JPG/PNG lain.");
    }
  };

  const handleAutoCalculateMacroFromBody = () => {
    const calc = calculateBodyMetricsAndTargets({
      gender: draftGender,
      age: Math.min(100, Math.max(12, Number(draftAge) || 25)),
      weightKg: Math.min(250, Math.max(30, Number(draftWeight) || 68)),
      heightCm: Math.min(230, Math.max(120, Number(draftHeight) || 170)),
      activityLevel: profile?.activity_level ?? "moderate",
      goalProgram: draftGoal,
    });
    setDraftKcal(String(calc.targetKcal));
    setDraftProt(String(calc.targetProteinG));
    setDraftCarbs(String(calc.targetCarbsG));
    setDraftFat(String(calc.targetFatG));
    showToast("Target kalori & makro dihitung otomatis dari data tubuhmu!");
  };

  const handleSaveFullCustomProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFullName =
      draftFullName.trim() || user?.email?.split("@")[0] || "Sobat Takar";
    const cleanUsername = draftUsername.trim().replace(/^@+/, "") || null;
    const cleanBio = draftBio.trim() || null;
    const cleanAge = Math.min(100, Math.max(12, Math.round(Number(draftAge) || 25)));
    const cleanWeight = Math.min(250, Math.max(30, Number(draftWeight) || 68));
    const cleanHeight = Math.min(230, Math.max(120, Number(draftHeight) || 170));

    const nextTarget = {
      daily_kcal: Math.max(800, Math.min(8000, Math.round(Number(draftKcal) || 2200))),
      daily_protein_g: Math.max(30, Math.min(500, Math.round(Number(draftProt) || 135))),
      daily_carbs_g: Math.max(0, Math.min(1000, Math.round(Number(draftCarbs) || 220))),
      daily_fat_g: Math.max(10, Math.min(400, Math.round(Number(draftFat) || 60))),
    };
    const nextWater = saveHydrationGoalMl(userId, Number(draftWaterMl) || 2500);
    setHydrationGoalMl(nextWater);

    setSavingCustomProfile(true);
    try {
      // 1. Simpan ke tabel Supabase user_profiles + user_targets via /api/profile
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          display_name: cleanFullName,
          username: cleanUsername,
          bio: cleanBio,
          avatar_url: draftAvatarUrl,
          avatar_preset: draftAvatarPreset,
          gender: draftGender,
          age: cleanAge,
          weight_kg: cleanWeight,
          height_cm: cleanHeight,
          activity_level: profile?.activity_level ?? "moderate",
          goal_program: draftGoal,
          custom_target_kcal: nextTarget.daily_kcal,
          custom_target_protein_g: nextTarget.daily_protein_g,
          custom_target_carbs_g: nextTarget.daily_carbs_g,
          custom_target_fat_g: nextTarget.daily_fat_g,
        }),
      });

      const calc = calculateBodyMetricsAndTargets({
        gender: draftGender,
        age: cleanAge,
        weightKg: cleanWeight,
        heightCm: cleanHeight,
        activityLevel: profile?.activity_level ?? "moderate",
        goalProgram: draftGoal,
      });

      const apiData = res.ok
        ? ((await res.json()) as { profile?: UserProfileRow })
        : null;

      const mergedProfile: UserProfileRow = {
        ...(profile ?? buildDefaultUserProfile(userId, cleanFullName)),
        ...(apiData?.profile ?? {}),
        display_name: cleanFullName,
        username: cleanUsername,
        bio: cleanBio,
        avatar_url: draftAvatarUrl,
        avatar_preset: draftAvatarPreset,
        gender: draftGender,
        age: cleanAge,
        weight_kg: cleanWeight,
        height_cm: cleanHeight,
        goal_program: draftGoal,
        bmi: calc.bmi,
        tdee_kcal: calc.tdeeKcal,
        target_kcal: nextTarget.daily_kcal,
        target_protein_g: nextTarget.daily_protein_g,
        target_carbs_g: nextTarget.daily_carbs_g,
        target_fat_g: nextTarget.daily_fat_g,
        onboarding_completed: true,
      };

      setProfile(mergedProfile);
      setTarget(nextTarget);

      // 2. Sinkronkan juga ke Supabase Auth user_metadata agar persisten lintas perangkat
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        void supabase.auth
          .updateUser({
            data: {
              full_name: cleanFullName,
              username: cleanUsername,
              bio: cleanBio,
              avatar_url: draftAvatarUrl,
              avatar_preset: draftAvatarPreset,
            },
          })
          .catch(() => undefined);
      }

      // 3. Simpan ke localStorage & broadcast perubahan real-time ke seluruh aplikasi
      if (userId) {
        try {
          localStorage.setItem(profileCacheKey, JSON.stringify(mergedProfile));
          localStorage.setItem(
            targetCacheKey,
            JSON.stringify({ id: userId, user_id: userId, ...nextTarget })
          );
        } catch {
          // Abaikan error kuota storage
        }
      }

      updateUserProfileLive({
        name: cleanFullName,
        username: cleanUsername,
        bio: cleanBio,
        avatarUrl: draftAvatarUrl,
        avatarPreset: draftAvatarPreset,
      });

      setCustomModalOpen(false);
      showToast("Custom Profil & Target berhasil disimpan secara real-time!");
    } catch {
      showToast("Terjadi gangguan saat menyimpan profil. Coba lagi.");
    } finally {
      setSavingCustomProfile(false);
    }
  };

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextPayload = {
      daily_kcal: Math.max(800, Math.min(8000, Math.round(Number(draftKcal) || 2200))),
      daily_protein_g: Math.max(30, Math.min(500, Math.round(Number(draftProt) || 135))),
      daily_carbs_g: Math.max(0, Math.min(1000, Math.round(Number(draftCarbs) || 220))),
      daily_fat_g: Math.max(10, Math.min(400, Math.round(Number(draftFat) || 60))),
    };
    const nextWater = saveHydrationGoalMl(userId, Number(draftWaterMl) || 2500);
    setHydrationGoalMl(nextWater);

    setSavingTarget(true);
    try {
      const res = await fetch("/api/targets", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify(nextPayload),
      });

      setTarget(nextPayload);
      if (targetCacheKey) {
        try {
          localStorage.setItem(
            targetCacheKey,
            JSON.stringify({ id: userId, user_id: userId, ...nextPayload })
          );
        } catch {
          // Abaikan error storage
        }
      }
      if (res.ok) {
        setEditingTarget(false);
        showToast("Target kalori, makro & hidrasi harian diperbarui!");
      }
    } finally {
      setSavingTarget(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      showToast("Kata sandi baru minimal 6 karakter.");
      return;
    }

    setSavingPassword(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { error } = await supabase.auth.updateUser({
          password: newPassword.trim(),
        });
        if (error) {
          showToast("Gagal memperbarui password. Coba login ulang.");
          return;
        }
      }
      setNewPassword("");
      setPasswordModalOpen(false);
      showToast("Kata sandi akun TAKAR berhasil diperbarui!");
    } finally {
      setSavingPassword(false);
    }
  };

  if (!user) {
    return <BentoInlineLoader message="Memuat Profil Pengguna..." />;
  }

  const liveFullName =
    profile?.display_name?.trim() || user.name || "Sobat Takar";
  const liveUsername = profile?.username?.trim() || user.username || null;
  const liveBio = profile?.bio?.trim() || user.bio || null;
  const liveAvatarUrl = profile?.avatar_url ?? user.avatarUrl ?? null;
  const liveAvatarPreset =
    profile?.avatar_preset ?? user.avatarPreset ?? "pastel:lavender";

  const weightKg = Number(profile?.weight_kg) || 68;
  const heightCm = Number(profile?.height_cm) || 170;
  const ageYears = Number(profile?.age) || 25;
  const bmi = Number(profile?.bmi) || 23.5;
  const streakDays = Math.max(
    0,
    Math.floor(Number(profile?.current_streak) || 0)
  );
  const rawGoal = profile?.goal_program;
  const goalKey: keyof typeof GOAL_LABELS =
    rawGoal === "cutting" || rawGoal === "bulking" || rawGoal === "rekomposisi"
      ? rawGoal
      : "rekomposisi";
  const safeDailyKcal = Number(target?.daily_kcal) || 2200;
  const safeDailyProtein = Number(target?.daily_protein_g) || 135;
  const safeDailyCarbs = Number(target?.daily_carbs_g) || 220;
  const safeDailyFat = Number(target?.daily_fat_g) || 60;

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

      <main className="space-y-5 px-5 pb-6 pt-[max(1.4rem,calc(env(safe-area-inset-top)+0.65rem))]">
        {/* ==================================================================
            1. KARTU HEADER CUSTOM PROFIL PENGGUNA + TOMBOL EDIT PROFIL
            ================================================================== */}
        <section className="rounded-[28px] border border-hairline bg-surface p-5 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <button
                type="button"
                onClick={handleOpenCustomModal}
                aria-label="Ubah foto avatar dan profil"
                className="group relative shrink-0"
              >
                <UserAvatar
                  name={liveFullName}
                  avatarUrl={liveAvatarUrl}
                  avatarPreset={liveAvatarPreset}
                  sizeClass="h-15 w-15 h-[58px] w-[58px]"
                  textClass="text-[18px]"
                />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#111111] text-white shadow-sm transition-transform group-hover:scale-110 dark:bg-white dark:text-[#111111]">
                  <Edit3 className="h-3 w-3" strokeWidth={2.3} />
                </span>
              </button>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="truncate text-[18px] font-extrabold tracking-[-0.02em] text-ink">
                    {liveFullName}
                  </h1>
                  {liveUsername && (
                    <span className="rounded-full bg-bento-lavender/35 px-2 py-0.5 text-[10.5px] font-extrabold text-ink dark:bg-bento-lavender dark:text-[#111111]">
                      @{liveUsername}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11.5px] font-medium text-ink-secondary">
                  {user.email} • {ageYears} thn • {weightKg}kg / {heightCm}cm
                </p>
                {liveBio && (
                  <p className="mt-1 line-clamp-2 text-[11.5px] font-semibold text-ink/85">
                    {liveBio}
                  </p>
                )}
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-bento-yellow px-3 py-1.5 text-[11.5px] font-extrabold tabular-nums text-[#111111]">
              {streakDays}d 🔥
            </span>
          </div>

          <div className="mt-3.5 flex items-center gap-2 border-t border-hairline pt-3">
            <button
              type="button"
              onClick={handleOpenCustomModal}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-bento-lavender px-4 text-[12px] font-extrabold text-[#111111] shadow-sm transition-transform hover:scale-[1.01] active:scale-[0.99]"
            >
              <Edit3 className="h-3.5 w-3.5" strokeWidth={2.3} />
              <span>Edit / Custom Profil Lengkap</span>
            </button>
            <Link
              href="/profile"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-subtle px-3.5 text-[12px] font-bold text-ink transition-transform hover:scale-[1.01] active:scale-[0.99]"
            >
              <ScanLine className="h-3.5 w-3.5 text-bento-pink" strokeWidth={2.2} />
              <span>3D Scanner</span>
            </Link>
          </div>
        </section>

        {/* ==================================================================
            2. BENTO ROW TARGET KALORI (MINT) & TARGET PROTEIN (SKY BLUE)
            ================================================================== */}
        <section className="grid grid-cols-2 gap-3.5">
          <div className="rounded-[24px] bg-bento-mint p-4 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-102">
            <span className="block text-[11px] font-bold text-[#111111]/70">
              Target Kalori
            </span>
            <p className="mt-1 text-[20px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111111]">
              {safeDailyKcal.toLocaleString("en-US")} kkal
            </p>
            <span className="mt-1 block text-[11px] font-semibold text-[#111111]/75">
              {GOAL_LABELS[goalKey]} Aktif
            </span>
          </div>

          <div className="rounded-[24px] bg-bento-blue p-4 text-[#111111] shadow-bento transition-transform duration-200 hover:scale-102">
            <span className="block text-[11px] font-bold text-[#111111]/70">
              Target Protein
            </span>
            <p className="mt-1 text-[20px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111111]">
              {safeDailyProtein}g / hr
            </p>
            <span className="mt-1 block text-[11px] font-semibold text-[#111111]/75">
              BMI {bmi.toFixed(1)} ({getBmiCategory(bmi)})
            </span>
          </div>
        </section>

        {/* ==================================================================
            3. PANEL TAMPILAN TEMA & KEAMANAN AKUN (TANPA AKSES ADMIN)
            ================================================================== */}
        <section className="rounded-[28px] border border-hairline bg-surface p-5 shadow-soft">
          <h2 className="px-1 text-[15px] font-extrabold tracking-[-0.02em] text-ink">
            Keamanan Akun &amp; Preferensi
          </h2>

          <div className="mt-3.5 space-y-2.5">
            {/* Toggle Light / Dark Mode */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-full items-center justify-between rounded-2xl bg-canvas px-4 py-3 text-left transition-colors hover:bg-subtle/60"
            >
              <span className="flex items-center gap-2.5 text-[12.5px] font-bold text-ink">
                {theme === "dark" ? (
                  <Moon
                    className="h-4 w-4 text-bento-lavender"
                    strokeWidth={2.1}
                  />
                ) : (
                  <Sun className="h-4 w-4 text-amber-500" strokeWidth={2.1} />
                )}
                <span>Mode Tampilan Aplikasi</span>
              </span>
              <span className="rounded-full bg-bento-lavender px-3 py-0.5 text-[11px] font-extrabold text-[#111111]">
                {theme === "dark" ? "Dark Mode" : "Light Mode"}
              </span>
            </button>

            {/* Ubah Password */}
            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-canvas px-4 py-3 text-left transition-colors hover:bg-subtle/60"
            >
              <span className="text-[12.5px] font-bold text-ink">
                Ubah Password &amp; PIN Keamanan
              </span>
              <ArrowRight
                className="h-4 w-4 text-ink-secondary"
                strokeWidth={2}
              />
            </button>

            {/* Autentikasi 2 Langkah */}
            <button
              type="button"
              onClick={() => {
                setTwoFactorEnabled((prev) => !prev);
                showToast(
                  !twoFactorEnabled
                    ? "Autentikasi 2 Langkah (2FA) diaktifkan."
                    : "Autentikasi 2 Langkah (2FA) dinonaktifkan."
                );
              }}
              className="flex w-full items-center justify-between rounded-2xl bg-canvas px-4 py-3 text-left transition-colors hover:bg-subtle/60"
            >
              <span className="text-[12.5px] font-bold text-ink">
                Autentikasi 2 Langkah (2FA)
              </span>
              <span
                className={[
                  "rounded-full px-2.5 py-0.5 text-[11px] font-extrabold",
                  twoFactorEnabled
                    ? "bg-bento-mint text-[#111111]"
                    : "bg-subtle text-ink-secondary",
                ].join(" ")}
              >
                {twoFactorEnabled ? "Aktif" : "Nonaktif"}
              </span>
            </button>

            {/* Pintasan Kalibrasi 3D Body Scanner */}
            <Link
              href="/profile"
              className="flex w-full items-center justify-between rounded-2xl bg-canvas px-4 py-3 transition-colors hover:bg-subtle/60"
            >
              <span className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
                <ScanLine
                  className="h-4 w-4 text-bento-pink"
                  strokeWidth={2.1}
                />
                <span>Kalibrasi Ulang 3D Bio-Scanner</span>
              </span>
              <span className="text-[11.5px] font-semibold text-ink-secondary">
                TDEE &amp; BMI
              </span>
            </Link>

            {/* Keluar Sesi Login */}
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex w-full items-center justify-between rounded-2xl bg-canvas px-4 py-3 text-left text-terracotta transition-colors hover:bg-terracotta-soft/60"
            >
              <span className="flex items-center gap-2 text-[12.5px] font-extrabold">
                <LogOut className="h-4 w-4" strokeWidth={2.1} />
                <span>Keluar dari Akun TAKAR</span>
              </span>
              <span className="text-[11px] font-semibold text-ink-secondary">
                Sesi Aktif
              </span>
            </button>
          </div>
        </section>

        {/* ==================================================================
            4. KARTU SOFT PINK (#FF85B3): TARGET MAKRO, KALORI & AIR HARIAN
            ================================================================== */}
        <section className="rounded-[28px] bg-bento-pink p-5 text-[#111111] shadow-bento">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-[#111111]">
              Target Makro &amp; Kalori Harian
            </h2>
            <button
              type="button"
              onClick={() => setEditingTarget((prev) => !prev)}
              className="rounded-full bg-white/90 px-3.5 py-1.5 text-[11.5px] font-extrabold text-[#111111] shadow-sm transition-transform hover:scale-105 active:scale-95"
            >
              {editingTarget ? "Tutup" : "Ubah Target"}
            </button>
          </div>

          <p className="mt-2.5 font-sans text-[13px] font-extrabold tabular-nums text-[#111111]">
            Protein {safeDailyProtein}g • Karbo {safeDailyCarbs}g • Lemak{" "}
            {safeDailyFat}g • Air {formatLiters(hydrationGoalMl)}L
          </p>
          <p className="mt-1.5 font-sans text-[12px] font-medium leading-relaxed text-[#111111]/85">
            Program {GOAL_LABELS[goalKey]} Aktif (
            {safeDailyKcal.toLocaleString("id-ID")} kkal/hari) — kalkulasi
            deterministik dari profil tubuhmu.
          </p>

          {editingTarget && (
            <form
              onSubmit={(e) => void handleSaveTargets(e)}
              className="mt-4 space-y-3.5 rounded-2xl bg-white/80 p-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-bold text-[#111111]/80">
                    Target Kalori (kkal)
                  </span>
                  <input
                    type="number"
                    value={draftKcal}
                    onChange={(e) => setDraftKcal(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-2xl bg-white px-3.5 text-[13px] font-bold tabular-nums text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]/20"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-[#111111]/80">
                    Target Protein (g)
                  </span>
                  <input
                    type="number"
                    value={draftProt}
                    onChange={(e) => setDraftProt(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-2xl bg-white px-3.5 text-[13px] font-bold tabular-nums text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]/20"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-[#111111]/80">
                    Target Karbo (g)
                  </span>
                  <input
                    type="number"
                    value={draftCarbs}
                    onChange={(e) => setDraftCarbs(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-2xl bg-white px-3.5 text-[13px] font-bold tabular-nums text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]/20"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-[#111111]/80">
                    Target Lemak (g)
                  </span>
                  <input
                    type="number"
                    value={draftFat}
                    onChange={(e) => setDraftFat(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-2xl bg-white px-3.5 text-[13px] font-bold tabular-nums text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]/20"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-bold text-[#111111]/80">
                  Target Hidrasi Harian (ml — cth: 2500 = 2.5L)
                </span>
                <input
                  type="number"
                  step={250}
                  value={draftWaterMl}
                  onChange={(e) => setDraftWaterMl(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-2xl bg-white px-3.5 text-[13px] font-bold tabular-nums text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]/20"
                />
              </label>

              <button
                type="submit"
                disabled={savingTarget}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#111111] text-[13px] font-extrabold text-white transition-transform active:scale-98 disabled:opacity-60"
              >
                {savingTarget ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Target Harian</span>
                )}
              </button>
            </form>
          )}
        </section>
      </main>

      {/* ====================================================================
          MODAL BENTO CUSTOM PROFIL LENGKAP (AVATAR, IDENTITAS, FISIK & MAKRO)
          ==================================================================== */}
      {customModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit dan Custom Profil Pengguna"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[3px] sm:items-center sm:px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCustomModalOpen(false);
          }}
        >
          <div className="flex max-h-[90dvh] w-full max-w-[430px] flex-col rounded-t-[32px] border border-hairline bg-canvas shadow-float sm:rounded-[32px] dark:border-[#2A2444] dark:bg-[#131022]">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-hairline px-5 py-4 dark:border-[#25203C]">
              <div>
                <span className="inline-block rounded-full bg-bento-lavender px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#111111]">
                  Custom Bento Profile
                </span>
                <h3 className="mt-1 text-[18px] font-extrabold tracking-[-0.02em] text-ink">
                  Edit Profil &amp; Target
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                aria-label="Tutup modal edit profil"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink-secondary hover:text-ink dark:bg-[#221D3A]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            {/* Scrollable Form */}
            <form
              onSubmit={(e) => void handleSaveFullCustomProfile(e)}
              className="space-y-4 overflow-y-auto px-5 py-4"
            >
              {/* 1. FOTO AVATAR: UPLOAD ATAU PRESET 3D / WARNA PASTEL */}
              <div className="rounded-3xl border border-hairline bg-surface p-4 dark:border-[#262040] dark:bg-[#19152B]">
                <div className="flex items-center gap-3.5">
                  <UserAvatar
                    name={draftFullName || liveFullName}
                    avatarUrl={draftAvatarUrl}
                    avatarPreset={draftAvatarPreset}
                    sizeClass="h-16 w-16"
                    textClass="text-[20px]"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[12.5px] font-extrabold text-ink">
                      Foto Avatar Kamu
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleAvatarFileSelect(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bento-pink px-3 text-[11.5px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                      >
                        <Camera className="h-3.5 w-3.5" strokeWidth={2.2} />
                        <span>Upload Foto</span>
                      </button>
                      {draftAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setDraftAvatarUrl(null)}
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-subtle px-3 text-[11px] font-bold text-ink-secondary hover:text-terracotta"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={2} />
                          <span>Pakai Preset</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pilihan Preset Avatar 3D */}
                <p className="mt-3 text-[11px] font-bold text-ink-secondary">
                  Atau pilih Preset Karakter 3D &amp; Warna Pastel:
                </p>
                <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {AVATAR_3D_PRESETS.map((p) => {
                    const selected = !draftAvatarUrl && draftAvatarPreset === p.key;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => {
                          setDraftAvatarUrl(null);
                          setDraftAvatarPreset(p.key);
                        }}
                        title={p.label}
                        style={{ backgroundColor: p.bgHex }}
                        className={[
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full p-1 transition-transform",
                          selected
                            ? "scale-105 ring-2 ring-[#FF85B3] ring-offset-2 ring-offset-canvas"
                            : "opacity-85 hover:opacity-100",
                        ].join(" ")}
                      >
                        <img
                          src={p.src}
                          alt={p.label}
                          decoding="async"
                          className="h-full w-full object-contain"
                        />
                      </button>
                    );
                  })}

                  {AVATAR_PASTEL_PRESETS.map((p) => {
                    const selected = !draftAvatarUrl && draftAvatarPreset === p.key;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => {
                          setDraftAvatarUrl(null);
                          setDraftAvatarPreset(p.key);
                        }}
                        title={`Inisial ${p.label}`}
                        style={{ backgroundColor: p.bgHex }}
                        className={[
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-[#111111] transition-transform",
                          selected
                            ? "scale-105 ring-2 ring-[#111111] ring-offset-2 ring-offset-canvas dark:ring-white"
                            : "opacity-85 hover:opacity-100",
                        ].join(" ")}
                      >
                        Aa
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. NAMA LENGKAP, USERNAME/PANGGILAN & BIO SINGKAT */}
              <div className="space-y-3 rounded-3xl border border-hairline bg-surface p-4 dark:border-[#262040] dark:bg-[#19152B]">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] font-bold text-ink-secondary">
                      Nama Lengkap
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={draftFullName}
                      onChange={(e) => setDraftFullName(e.target.value)}
                      placeholder="Nama lengkapmu"
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3.5 text-[12.5px] font-bold text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-bold text-ink-secondary">
                      Username / Panggilan
                    </span>
                    <input
                      type="text"
                      maxLength={40}
                      value={draftUsername}
                      onChange={(e) => setDraftUsername(e.target.value)}
                      placeholder="cth: najwan"
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3.5 text-[12.5px] font-bold text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-bold text-ink-secondary">
                    Bio Singkat
                  </span>
                  <textarea
                    rows={2}
                    maxLength={160}
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    placeholder="Tulis target sehatmu (cth: Rekomposisi & makan bersih warteg!)"
                    className="mt-1 w-full resize-none rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-[12.5px] font-medium text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                  />
                </label>
              </div>

              {/* 3. DATA FISIK: JENIS KELAMIN, USIA, BERAT, TINGGI & PROGRAM */}
              <div className="space-y-3 rounded-3xl border border-hairline bg-surface p-4 dark:border-[#262040] dark:bg-[#19152B]">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-extrabold text-ink">
                    Profil Fisik &amp; Program
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-full bg-canvas p-1 dark:bg-[#100D1C]">
                    <button
                      type="button"
                      onClick={() => setDraftGender("pria")}
                      className={[
                        "rounded-full px-3 py-1 text-[11px] transition-all",
                        draftGender === "pria"
                          ? "bg-bento-pink font-extrabold text-[#111111]"
                          : "font-semibold text-ink-secondary",
                      ].join(" ")}
                    >
                      Pria
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftGender("wanita")}
                      className={[
                        "rounded-full px-3 py-1 text-[11px] transition-all",
                        draftGender === "wanita"
                          ? "bg-bento-pink font-extrabold text-[#111111]"
                          : "font-semibold text-ink-secondary",
                      ].join(" ")}
                    >
                      Wanita
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Usia (thn)
                    </span>
                    <input
                      type="number"
                      min={12}
                      max={100}
                      value={draftAge}
                      onChange={(e) => setDraftAge(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3 text-center font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Berat (kg)
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      min={30}
                      max={250}
                      value={draftWeight}
                      onChange={(e) => setDraftWeight(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3 text-center font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Tinggi (cm)
                    </span>
                    <input
                      type="number"
                      min={120}
                      max={230}
                      value={draftHeight}
                      onChange={(e) => setDraftHeight(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3 text-center font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-1.5 rounded-full bg-canvas p-1 dark:bg-[#100D1C]">
                  {(["cutting", "rekomposisi", "bulking"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setDraftGoal(g)}
                      className={[
                        "h-8 rounded-full text-[11px] transition-all",
                        draftGoal === g
                          ? "bg-bento-lavender font-extrabold text-[#111111]"
                          : "font-semibold text-ink-secondary",
                      ].join(" ")}
                    >
                      {GOAL_LABELS[g]}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. TARGET KALORI & MAKRO HARIAN */}
              <div className="space-y-2.5 rounded-3xl border border-hairline bg-surface p-4 dark:border-[#262040] dark:bg-[#19152B]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-extrabold text-ink">
                    Target Kalori &amp; Makro
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoCalculateMacroFromBody}
                    className="inline-flex items-center gap-1 rounded-full bg-bento-mint px-2.5 py-1 text-[10.5px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                  >
                    <Sparkles className="h-3 w-3" strokeWidth={2.3} />
                    <span>Hitung Otomatis TDEE</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Kalori (kkal)
                    </span>
                    <input
                      type="number"
                      value={draftKcal}
                      onChange={(e) => setDraftKcal(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3.5 font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Protein (g)
                    </span>
                    <input
                      type="number"
                      value={draftProt}
                      onChange={(e) => setDraftProt(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3.5 font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Karbohidrat (g)
                    </span>
                    <input
                      type="number"
                      value={draftCarbs}
                      onChange={(e) => setDraftCarbs(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3.5 font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-ink-secondary">
                      Lemak (g)
                    </span>
                    <input
                      type="number"
                      value={draftFat}
                      onChange={(e) => setDraftFat(e.target.value)}
                      className="mt-1 h-10 w-full rounded-full border border-hairline bg-canvas px-3.5 font-mono text-[13px] font-extrabold tabular-nums text-ink focus:border-bento-lavender focus:outline-none dark:border-[#2D264C] dark:bg-[#100D1C]"
                    />
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingCustomProfile}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF85B3] to-[#FFC145] text-[14px] font-extrabold text-[#111111] shadow-[0_12px_28px_rgba(255,133,179,0.26)] transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-65"
              >
                {savingCustomProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#111111]" />
                    <span>Menyimpan ke Supabase...</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 text-[#111111]" strokeWidth={2.5} />
                    <span>Simpan Custom Profil</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ubah Kata Sandi */}
      {passwordModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-5 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPasswordModalOpen(false);
          }}
        >
          <div className="w-full max-w-[360px] rounded-[28px] border border-hairline bg-canvas p-5 shadow-float">
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-extrabold text-ink">
                Ubah Kata Sandi
              </h3>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface text-ink-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleUpdatePassword(e)}
              className="mt-4 space-y-3"
            >
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Masukkan kata sandi baru (min. 6 karakter)"
                className="h-11 w-full rounded-full border border-hairline bg-surface px-4 text-[13px] font-medium text-ink focus:border-bento-lavender focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingPassword}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-[13px] font-extrabold text-white dark:bg-white dark:text-[#111111]"
              >
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span>Perbarui Kata Sandi</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
