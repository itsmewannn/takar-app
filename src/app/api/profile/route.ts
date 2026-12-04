import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildDefaultUserProfile,
  calculateBodyMetricsAndTargets,
} from "@/lib/body-profile-engine";
import {
  getFallbackUserProfile,
  updateFallbackUserTarget,
  upsertFallbackUserProfile,
} from "@/lib/mock-fallback";
import { getAuthenticatedRequestContext } from "@/lib/supabase/server";
import type { UserProfileRow } from "@/types/database.types";

const SaveBodyProfileSchema = z.object({
  display_name: z.string().max(80).nullable().optional(),
  username: z.string().max(40).nullable().optional(),
  bio: z.string().max(180).nullable().optional(),
  avatar_url: z.string().max(260000).nullable().optional(),
  avatar_preset: z.string().max(50).nullable().optional(),
  gender: z.enum(["pria", "wanita"]),
  age: z.number().int().min(12).max(100),
  weight_kg: z.number().min(30).max(250),
  height_cm: z.number().min(120).max(230),
  activity_level: z.enum(["sedentary", "light", "moderate", "active"]),
  goal_program: z.enum(["cutting", "bulking", "rekomposisi"]),
  custom_target_kcal: z.number().int().min(800).max(8000).optional(),
  custom_target_protein_g: z.number().int().min(30).max(500).optional(),
  custom_target_carbs_g: z.number().int().min(0).max(1000).optional(),
  custom_target_fat_g: z.number().int().min(10).max(400).optional(),
  hydration_goal_ml: z.number().int().min(500).max(15000).optional(),
});

const PatchStreakProfileSchema = z.object({
  display_name: z.string().max(80).nullable().optional(),
  username: z.string().max(40).nullable().optional(),
  bio: z.string().max(180).nullable().optional(),
  avatar_url: z.string().max(260000).nullable().optional(),
  avatar_preset: z.string().max(50).nullable().optional(),
  current_streak: z.number().int().min(0).optional(),
  longest_streak: z.number().int().min(0).optional(),
  last_logged_date: z.string().nullable().optional(),
  streak_history: z.array(z.string()).optional(),
  last_celebrated_month: z.number().int().min(0).optional(),
  onboarding_completed: z.boolean().optional(),
});

function normalizeProfileRow(
  userId: string,
  row: Record<string, unknown>,
  meta?: Record<string, unknown>
): UserProfileRow {
  const rawHistory = row.streak_history;
  const streakHistory = Array.isArray(rawHistory)
    ? rawHistory.map(String)
    : [];

  return {
    user_id: userId,
    display_name: row.display_name
      ? String(row.display_name)
      : row.full_name
        ? String(row.full_name)
        : typeof meta?.full_name === "string"
          ? meta.full_name
          : null,
    username: row.username
      ? String(row.username)
      : typeof meta?.username === "string"
        ? meta.username
        : null,
    bio: row.bio
      ? String(row.bio)
      : typeof meta?.bio === "string"
        ? meta.bio
        : null,
    avatar_url: row.avatar_url
      ? String(row.avatar_url)
      : typeof meta?.avatar_url === "string"
        ? meta.avatar_url
        : null,
    avatar_preset: row.avatar_preset
      ? String(row.avatar_preset)
      : typeof meta?.avatar_preset === "string"
        ? meta.avatar_preset
        : null,
    gender: row.gender === "wanita" ? "wanita" : "pria",
    age: Number(row.age ?? 25),
    weight_kg: Number(row.weight_kg ?? 68),
    height_cm: Number(row.height_cm ?? 170),
    activity_level:
      (row.activity_level as UserProfileRow["activity_level"]) ?? "moderate",
    goal_program:
      (row.goal_program as UserProfileRow["goal_program"]) ?? "rekomposisi",
    bmi: Number(row.bmi ?? 23.5),
    tdee_kcal: Number(row.tdee_kcal ?? 2200),
    target_kcal: Number(row.target_kcal ?? 2200),
    target_protein_g: Number(row.target_protein_g ?? 135),
    target_carbs_g: Number(row.target_carbs_g ?? 220),
    target_fat_g: Number(row.target_fat_g ?? 60),
    current_streak: Number(row.current_streak ?? 0),
    longest_streak: Number(row.longest_streak ?? 0),
    last_logged_date: row.last_logged_date
      ? String(row.last_logged_date).slice(0, 10)
      : null,
    streak_history: streakHistory,
    last_celebrated_month: Number(row.last_celebrated_month ?? 0),
    onboarding_completed: Boolean(row.onboarding_completed),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function GET(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 }
    );
  }

  const { supabase, userId } = auth;
  if (!supabase) {
    return NextResponse.json({
      profile: getFallbackUserProfile(userId),
      source: "local_fallback",
    });
  }

  const [{ data, error }, userRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.auth.getUser().catch(() => ({ data: { user: null } })),
  ]);

  const userMeta = (userRes?.data?.user?.user_metadata ?? {}) as Record<
    string,
    unknown
  >;

  if (error) {
    return NextResponse.json({
      profile: getFallbackUserProfile(userId),
      source: "local_fallback",
    });
  }

  if (!data) {
    const def = buildDefaultUserProfile(
      userId,
      typeof userMeta.full_name === "string" ? userMeta.full_name : null
    );
    return NextResponse.json({
      profile: {
        ...def,
        username:
          typeof userMeta.username === "string" ? userMeta.username : null,
        bio: typeof userMeta.bio === "string" ? userMeta.bio : null,
        avatar_url:
          typeof userMeta.avatar_url === "string" ? userMeta.avatar_url : null,
        avatar_preset:
          typeof userMeta.avatar_preset === "string"
            ? userMeta.avatar_preset
            : null,
      },
      source: "supabase_default",
    });
  }

  const rowObj = data as Record<string, unknown>;
  return NextResponse.json({
    profile: normalizeProfileRow(userId, rowObj, userMeta),
    role: rowObj.role === "admin" ? "admin" : "user",
    source: "supabase",
  });
}

/**
 * PUT /api/profile — Simpan profil tubuh & custom profil lengkap ke public.profiles
 * (tanpa menyentuh kolom role agar mematuhi RLS & trigger proteksi role).
 */
export async function PUT(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 }
    );
  }

  const { supabase, userId, email } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = SaveBodyProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data profil tubuh di luar batas wajar.",
          issues: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const calc = calculateBodyMetricsAndTargets({
      gender: input.gender,
      age: input.age,
      weightKg: input.weight_kg,
      heightCm: input.height_cm,
      activityLevel: input.activity_level,
      goalProgram: input.goal_program,
    });

    const targetPayload = {
      daily_kcal: input.custom_target_kcal ?? calc.targetKcal,
      daily_protein_g: input.custom_target_protein_g ?? calc.targetProteinG,
      daily_carbs_g: input.custom_target_carbs_g ?? calc.targetCarbsG,
      daily_fat_g: input.custom_target_fat_g ?? calc.targetFatG,
    };

    const profileRowPayload: Record<string, unknown> = {
      id: userId,
      ...(email ? { email } : {}),
      full_name: input.display_name ?? null,
      display_name: input.display_name ?? null,
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.avatar_url !== undefined
        ? { avatar_url: input.avatar_url }
        : {}),
      ...(input.avatar_preset !== undefined
        ? { avatar_preset: input.avatar_preset }
        : {}),
      gender: input.gender,
      age: input.age,
      weight_kg: input.weight_kg,
      height_cm: input.height_cm,
      activity_level: input.activity_level,
      goal_program: input.goal_program,
      bmi: calc.bmi,
      tdee_kcal: calc.tdeeKcal,
      target_kcal: targetPayload.daily_kcal,
      target_protein_g: targetPayload.daily_protein_g,
      target_carbs_g: targetPayload.daily_carbs_g,
      target_fat_g: targetPayload.daily_fat_g,
      ...(input.hydration_goal_ml !== undefined
        ? { hydration_goal_ml: input.hydration_goal_ml }
        : {}),
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const updatedProfile = upsertFallbackUserProfile(
        userId,
        profileRowPayload as Partial<UserProfileRow>
      );
      updateFallbackUserTarget(userId, targetPayload);
      return NextResponse.json({
        profile: updatedProfile,
        target: targetPayload,
        source: "local_fallback",
      });
    }

    await supabase.from("user_targets").upsert(
      {
        id: userId,
        user_id: userId,
        ...targetPayload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    const { data, error } = await supabase
      .from("profiles")
      .upsert(profileRowPayload, { onConflict: "id" })
      .select("*")
      .single();

    if (error || !data) {
      const fallbackProfile = upsertFallbackUserProfile(
        userId,
        profileRowPayload as Partial<UserProfileRow>
      );
      updateFallbackUserTarget(userId, targetPayload);
      return NextResponse.json({
        profile: fallbackProfile,
        target: targetPayload,
        source: "local_fallback",
      });
    }

    return NextResponse.json({
      profile: normalizeProfileRow(userId, data as Record<string, unknown>),
      target: targetPayload,
      source: "supabase",
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan profil tubuh." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/profile — Update cepat data streak harian & atribut ringan di public.profiles.
 */
export async function PATCH(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 }
    );
  }

  const { supabase, userId, email } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = PatchStreakProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload profil tidak valid." },
        { status: 400 }
      );
    }

    const patchData = parsed.data;

    if (!supabase) {
      const updated = upsertFallbackUserProfile(userId, patchData);
      return NextResponse.json({ profile: updated, source: "local_fallback" });
    }

    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: userId,
          ...(email ? { email } : {}),
          ...(patchData.display_name !== undefined
            ? {
                full_name: patchData.display_name,
                display_name: patchData.display_name,
              }
            : {}),
          ...patchData,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      const fallbackUpdated = upsertFallbackUserProfile(userId, patchData);
      return NextResponse.json({
        profile: fallbackUpdated,
        source: "local_fallback",
      });
    }

    return NextResponse.json({
      profile: normalizeProfileRow(userId, data as Record<string, unknown>),
      source: "supabase",
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui konsistensi harian." },
      { status: 500 }
    );
  }
}
