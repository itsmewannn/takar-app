import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getRuntimeTkpiCatalog,
  upsertRuntimeTkpiFood,
} from "@/lib/admin-catalog-store";
import {
  getAuthenticatedAdminContext,
  getSupabaseServerClient,
} from "@/lib/supabase/server";
import type { TkpiFood } from "@/types/nutrition.types";

const AdminFoodSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2).max(120),
  aliases: z.array(z.string().trim()).optional().default([]),
  category: z.enum([
    "karbo",
    "protein_hewani",
    "protein_nabati",
    "sayur",
    "sambal_pelengkap",
  ]),
  kcal_per_100g: z.number().nonnegative().max(1200),
  protein_per_100g: z.number().nonnegative().max(120),
  carbs_per_100g: z.number().nonnegative().max(120),
  fat_per_100g: z.number().nonnegative().max(120),
  default_unit_type: z.enum(["centong", "potong", "sdm", "butir", "mangkuk"]),
  grams_per_unit: z.number().positive().max(1500),
});

export async function GET() {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("food_catalog")
      .select("*")
      .order("name", { ascending: true });
    if (!error && data && data.length > 0) {
      const foods: TkpiFood[] = data.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        aliases: Array.isArray(row.aliases) ? row.aliases.map(String) : [],
        category: row.category,
        kcal_per_100g: Number(row.kcal_per_100g),
        protein_per_100g: Number(row.protein_per_100g),
        carbs_per_100g: Number(row.carbs_per_100g),
        fat_per_100g: Number(row.fat_per_100g),
        default_unit_type: row.default_unit_type,
        grams_per_unit: Number(row.grams_per_unit),
      }));
      return NextResponse.json({ foods, source: "supabase" });
    }
  }

  return NextResponse.json({
    foods: getRuntimeTkpiCatalog(),
    source: "runtime_catalog",
  });
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = AdminFoodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data katalog makanan tidak valid." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const slugId =
      input.id ??
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") +
        `-${Date.now().toString().slice(-4)}`;

    const newFood: TkpiFood = {
      id: slugId,
      name: input.name,
      aliases:
        input.aliases.length > 0 ? input.aliases : [input.name.toLowerCase()],
      category: input.category,
      kcal_per_100g: input.kcal_per_100g,
      protein_per_100g: input.protein_per_100g,
      carbs_per_100g: input.carbs_per_100g,
      fat_per_100g: input.fat_per_100g,
      default_unit_type: input.default_unit_type,
      grams_per_unit: input.grams_per_unit,
    };

    // Jika request membawa sesi Supabase dengan role = 'admin', simpan langsung ke food_catalog & tkpi_foods
    const adminCtx = await getAuthenticatedAdminContext(request);
    if (adminCtx?.supabase) {
      await Promise.all([
        adminCtx.supabase.from("food_catalog").upsert({
          ...newFood,
          created_by: adminCtx.userId,
          updated_at: new Date().toISOString(),
        }),
        adminCtx.supabase.from("tkpi_foods").upsert(newFood),
      ]);
    }

    upsertRuntimeTkpiFood(newFood);
    return NextResponse.json({ food: newFood }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal menambahkan item katalog makanan." },
      { status: 500 }
    );
  }
}
