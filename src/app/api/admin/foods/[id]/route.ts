import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteRuntimeTkpiFood,
  getRuntimeTkpiCatalog,
  upsertRuntimeTkpiFood,
} from "@/lib/admin-catalog-store";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { TkpiFood } from "@/types/nutrition.types";

const UpdateAdminFoodSchema = z.object({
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

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body: unknown = await request.json();
    const parsed = UpdateAdminFoodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data pembaruan katalog tidak valid." },
        { status: 400 }
      );
    }

    const existing = getRuntimeTkpiCatalog().find((f) => f.id === id);
    const updated: TkpiFood = {
      id,
      name: parsed.data.name,
      aliases:
        parsed.data.aliases.length > 0
          ? parsed.data.aliases
          : existing?.aliases ?? [parsed.data.name.toLowerCase()],
      category: parsed.data.category,
      kcal_per_100g: parsed.data.kcal_per_100g,
      protein_per_100g: parsed.data.protein_per_100g,
      carbs_per_100g: parsed.data.carbs_per_100g,
      fat_per_100g: parsed.data.fat_per_100g,
      default_unit_type: parsed.data.default_unit_type,
      grams_per_unit: parsed.data.grams_per_unit,
    };

    const supabase = getSupabaseServerClient();
    if (supabase) {
      await supabase.from("tkpi_foods").upsert(updated).eq("id", id);
    }

    upsertRuntimeTkpiFood(updated);
    return NextResponse.json({ food: updated });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui item katalog makanan." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    await supabase.from("tkpi_foods").delete().eq("id", id);
  }

  deleteRuntimeTkpiFood(id);
  return NextResponse.json({ deleted: id });
}
