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
    target_protein_g: Number(row.target_protein_g ?? 136),
    target_carbs_g: Number(row.target_carbs_g ?? 235),
    target_fat_g: Number(row.target_fat_g ?? 65),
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
    supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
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

  return NextResponse.json({
    profile: normalizeProfileRow(
      userId,
      data as Record<string, unknown>,
      userMeta
    ),
    source: "supabase",
  });
}

/**
 * PUT /api/profile — Simpan profil tubuh & custom profil lengkap ke Supabase
 * (user_profiles + user_targets), baik dari 3D Bio-Scanner maupun form Custom Profil.
 */
export async function PUT(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 }
    );
  }

  const { supabase, userId } = auth;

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

    const coreProfilePatch: Partial<UserProfileRow> = {
      display_name: input.display_name ?? null,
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
      onboarding_completed: true,
    };

    const extendedMetaPatch: Partial<UserProfileRow> = {
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.avatar_url !== undefined
        ? { avatar_url: input.avatar_url }
        : {}),
      ...(input.avatar_preset !== undefined
        ? { avatar_preset: input.avatar_preset }
        : {}),
    };

    const fullProfilePatch: Partial<UserProfileRow> = {
      ...coreProfilePatch,
      ...extendedMetaPatch,
    };

    if (!supabase) {
      const updatedProfile = upsertFallbackUserProfile(userId, fullProfilePatch);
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

    // Upsert ke user_profiles (fallback otomatis ke kolom inti bila skema cloud belum di-migrate)
    let { data, error } = await supabase
      .from("user_profiles")
      .upsert(
        {
          user_id: userId,
          ...fullProfilePatch,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      const retryCore = await supabase
        .from("user_profiles")
        .upsert(
          {
            user_id: userId,
            ...coreProfilePatch,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        )
        .select("*")
        .single();
      data = retryCore.data;
      error = retryCore.error;
    }

    if (error || !data) {
      const fallbackProfile = upsertFallbackUserProfile(userId, fullProfilePatch);
      updateFallbackUserTarget(userId, targetPayload);
      return NextResponse.json({
        profile: fallbackProfile,
        target: targetPayload,
        source: "local_fallback",
      });
    }

    const normalized = normalizeProfileRow(
      userId,
      {
        ...(data as Record<string, unknown>),
        ...extendedMetaPatch,
      }
    );

    return NextResponse.json({
      profile: normalized,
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
 * PATCH /api/profile — Update cepat data streak harian & atribut ringan.
 */
export async function PATCH(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 }
    );
  }

  const { supabase, userId } = auth;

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

    const { data: existing } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    const baseRow = existing
      ? {}
      : (() => {
          const def = buildDefaultUserProfile(userId);
          return {
            gender: def.gender,
            age: def.age,
            weight_kg: def.weight_kg,
            height_cm: def.height_cm,
            activity_level: def.activity_level,
            goal_program: def.goal_program,
            bmi: def.bmi,
            tdee_kcal: def.tdee_kcal,
            target_kcal: def.target_kcal,
            target_protein_g: def.target_protein_g,
            target_carbs_g: def.target_carbs_g,
            target_fat_g: def.target_fat_g,
          };
        })();

    const coreOnlyPatch: Record<string, unknown> = {};
    for (const key of [
      "display_name",
      "current_streak",
      "longest_streak",
      "last_logged_date",
      "streak_history",
      "last_celebrated_month",
      "onboarding_completed",
    ] as const) {
      if (patchData[key] !== undefined) {
        coreOnlyPatch[key] = patchData[key];
      }
    }

    let { data, error } = await supabase
      .from("user_profiles")
      .upsert(
        {
          user_id: userId,
          ...baseRow,
          ...patchData,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      const retry = await supabase
        .from("user_profiles")
        .upsert(
          {
            user_id: userId,
            ...baseRow,
            ...coreOnlyPatch,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        )
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      const fallbackUpdated = upsertFallbackUserProfile(userId, patchData);
      return NextResponse.json({
        profile: fallbackUpdated,
        source: "local_fallback",
      });
    }

    return NextResponse.json({
      profile: normalizeProfileRow(userId, {
        ...(data as Record<string, unknown>),
        ...patchData,
      }),
      source: "supabase",
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui konsistensi harian." },
      { status: 500 }
    );
  }
}
