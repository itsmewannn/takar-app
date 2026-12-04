import { NextResponse } from "next/server";
import { CreateMealPayloadSchema } from "@/schemas/meal-payload.schema";
import {
  createFallbackMeal,
  listFallbackMealsForDate,
} from "@/lib/mock-fallback";
import { getAuthenticatedRequestContext } from "@/lib/supabase/server";
import type { MealItemRow, MealLogWithItems } from "@/types/database.types";

function mapFoodLogRowToMealLog(row: Record<string, unknown>): MealLogWithItems {
  const mealLogId = String(row.id);
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const meal_items: MealItemRow[] = rawItems.map(
    (it: Record<string, unknown>, idx: number) => ({
      id: typeof it?.id === "string" ? it.id : `${mealLogId}-item-${idx}`,
      meal_log_id: mealLogId,
      tkpi_food_id: String(it?.tkpi_food_id ?? "custom-item"),
      display_name: String(it?.display_name ?? "Makanan"),
      cooking_method: (it?.cooking_method as MealItemRow["cooking_method"]) ?? "kukus_rebus",
      grams: Number(it?.grams ?? 100),
      kcal: Math.round(Number(it?.kcal ?? 0)),
      protein_g: Number(it?.protein_g ?? 0),
      carbs_g: Number(it?.carbs_g ?? 0),
      fat_g: Number(it?.fat_g ?? 0),
      hidden_kcal: Math.round(Number(it?.hidden_kcal ?? 0)),
    })
  );

  return {
    id: mealLogId,
    user_id: typeof row.user_id === "string" ? row.user_id : undefined,
    logged_at: String(row.logged_at ?? new Date().toISOString()),
    meal_type: (row.meal_type as MealLogWithItems["meal_type"]) ?? "makan_siang",
    image_url: typeof row.image_url === "string" ? row.image_url : null,
    total_kcal: Math.round(Number(row.total_kcal ?? 0)),
    total_protein_g: Number(row.total_protein_g ?? 0),
    total_carbs_g: Number(row.total_carbs_g ?? 0),
    total_fat_g: Number(row.total_fat_g ?? 0),
    reference_calibrated: Boolean(row.reference_calibrated),
    meal_items,
  };
}

export async function GET(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan. Silakan masuk ke akun TAKAR." },
      { status: 401 }
    );
  }

  const { supabase, userId } = auth;
  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date") ?? undefined;

  if (!supabase) {
    return NextResponse.json({
      meals: listFallbackMealsForDate(userId, dateParam),
      source: "local_fallback",
    });
  }

  let query = supabase
    .from("food_logs")
    .select("*")
    .eq("user_id", userId)
    .order("logged_at", { ascending: false });

  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    query = query
      .gte("logged_at", `${dateParam}T00:00:00.000Z`)
      .lte("logged_at", `${dateParam}T23:59:59.999Z`);
  }

  const { data, error } = await query;
  if (error || !data) {
    return NextResponse.json({
      meals: listFallbackMealsForDate(userId, dateParam),
      source: "local_fallback",
    });
  }

  const meals = data.map((row) =>
    mapFoodLogRowToMealLog(row as Record<string, unknown>)
  );

  return NextResponse.json({
    meals,
    source: "supabase",
  });
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan. Silakan masuk ke akun TAKAR." },
      { status: 401 }
    );
  }

  const { supabase, userId } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = CreateMealPayloadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Data catatan makan tidak valid.",
          issues: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    if (!supabase) {
      const created = createFallbackMeal(userId, payload);
      return NextResponse.json(
        { meal: created, source: "local_fallback" },
        { status: 201 }
      );
    }

    const totalHiddenKcal = payload.items.reduce(
      (sum, it) => sum + Math.round(Number(it.hidden_kcal || 0)),
      0
    );

    const { data: foodLogRow, error: foodLogError } = await supabase
      .from("food_logs")
      .insert({
        user_id: userId,
        meal_type: payload.meal_type,
        image_url: payload.image_url ?? null,
        total_kcal: payload.total_kcal,
        total_protein_g: payload.total_protein_g,
        total_carbs_g: payload.total_carbs_g,
        total_fat_g: payload.total_fat_g,
        hidden_kcal: totalHiddenKcal,
        reference_calibrated: payload.reference_calibrated,
        items: payload.items,
      })
      .select("*")
      .single();

    if (foodLogError || !foodLogRow) {
      const fallbackCreated = createFallbackMeal(userId, payload);
      return NextResponse.json(
        { meal: fallbackCreated, source: "local_fallback" },
        { status: 201 }
      );
    }

    return NextResponse.json(
      {
        meal: mapFoodLogRowToMealLog(foodLogRow as Record<string, unknown>),
        source: "supabase",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan catatan makan." },
      { status: 500 }
    );
  }
}
