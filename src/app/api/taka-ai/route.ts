import { NextResponse } from "next/server";
import {
  GoogleGenerativeAI,
  SchemaType,
  type Content,
  type ResponseSchema,
} from "@google/generative-ai";
import { z } from "zod";
import { getRuntimeTkpiCatalog } from "@/lib/admin-catalog-store";
import {
  buildCalculatedItem,
  COOKING_MODIFIERS,
  roundToOneDecimal,
  sumMealMacros,
} from "@/lib/nutrition-engine";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { matchTkpiFood } from "@/lib/tkpi-matcher";
import type {
  CookingMethod,
  MealType,
  TkpiFood,
} from "@/types/nutrition.types";

const COOKING_METHOD_ENUM = [
  "kukus_rebus",
  "panggang",
  "tumis",
  "goreng",
  "goreng_tepung",
  "balado",
  "santan",
  "kecap_manis",
] as const;

const MEAL_TYPE_ENUM = [
  "sarapan",
  "makan_siang",
  "makan_malam",
  "camilan",
] as const;

const ChatHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().min(1).max(2400),
});

const UserContextSchema = z.object({
  userName: z.string().max(80).default("Sobat"),
  gender: z.enum(["pria", "wanita"]).optional().default("pria"),
  age: z.number().min(10).max(100).optional().default(25),
  weightKg: z.number().min(25).max(260).optional().default(68),
  heightCm: z.number().min(110).max(240).optional().default(170),
  bmi: z.number().min(10).max(65).optional().default(23.5),
  goal: z.enum(["Cutting", "Rekomposisi", "Bulking"]).default("Rekomposisi"),
  streakDays: z.number().int().min(0).optional().default(0),
  consumedKcal: z.number().nonnegative().default(0),
  targetKcal: z.number().positive().default(2200),
  consumedProteinG: z.number().nonnegative().default(0),
  targetProteinG: z.number().positive().default(135),
  consumedCarbsG: z.number().nonnegative().optional().default(0),
  targetCarbsG: z.number().nonnegative().optional().default(220),
  consumedFatG: z.number().nonnegative().optional().default(0),
  targetFatG: z.number().nonnegative().optional().default(60),
  hiddenKcal: z.number().nonnegative().optional().default(0),
  hydrationMl: z.number().nonnegative().optional().default(1500),
  hydrationGoalMl: z.number().positive().optional().default(2500),
  todayMealsSummary: z.array(z.string().max(160)).max(20).optional().default([]),
  localTimeLabel: z.string().max(60).optional().default("Hari ini"),
});

const TakaChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  history: z.array(ChatHistoryItemSchema).max(24).optional().default([]),
  context: UserContextSchema,
});

export interface TakaPackageItemPayload {
  tkpi_food_id: string;
  display_name: string;
  cooking_method: CookingMethod;
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  hidden_kcal: number;
}

export interface TakaRecommendedPackage {
  id: string;
  title: string;
  portion_note: string;
  reason: string;
  meal_type: MealType;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  hidden_kcal: number;
  items: TakaPackageItemPayload[];
}

export interface TakaChatApiResponse {
  reply: string;
  should_show_menus: boolean;
  menus: TakaRecommendedPackage[];
  source: "gemini_2_5_flash" | "fallback_no_key" | "fallback_error";
  notice?: string;
}

const GEMINI_TAKA_RESPONSE_SCHEMA: ResponseSchema = {
  type: SchemaType.OBJECT,
  required: ["reply", "should_show_menus", "recommended_packages"],
  properties: {
    reply: {
      type: SchemaType.STRING,
      description:
        "Jawaban konsultasi TAKA AI dalam Bahasa Indonesia yang hangat, natural, suportif, tidak kaku, dan relevan dengan pertanyaan serta konteks nutrisi real-time user. Jangan mengarang angka kalori/makro mentah yang bertentangan dengan tabel TKPI.",
    },
    should_show_menus: {
      type: SchemaType.BOOLEAN,
      description:
        "Bernilai true jika user meminta ide makanan/menu/lauk/jajanan atau jika menyertakan kartu paket menu konkret akan sangat membantu; bernilai false jika diskusi murni membahas tidur, olahraga, recovery, hidrasi, atau motivasi umum.",
    },
    recommended_packages: {
      type: SchemaType.ARRAY,
      description:
        "0 hingga 2 paket kombinasi makanan lokal dari katalog TKPI (kosongkan [] bila should_show_menus = false). Sistem backend akan menghitung total kalori dan makronutrisi paket ini secara deterministik.",
      items: {
        type: SchemaType.OBJECT,
        required: ["title", "reason", "meal_type", "items"],
        properties: {
          title: {
            type: SchemaType.STRING,
            description:
              "Judul paket menu lokal yang ringkas & menarik (cth: 'Dada Ayam Bakar + Tempe Kukus + Nasi Merah').",
          },
          reason: {
            type: SchemaType.STRING,
            description:
              "1 kalimat singkat alasan kenapa paket ini pas dengan sisa kalori/protein atau kebutuhan user.",
          },
          meal_type: {
            type: SchemaType.STRING,
            format: "enum",
            enum: [...MEAL_TYPE_ENUM],
          },
          items: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              required: ["food_id", "unit_qty", "cooking_method"],
              properties: {
                food_id: {
                  type: SchemaType.STRING,
                  description:
                    "ID makanan persis dari daftar katalog TKPI yang diberikan di systemInstruction.",
                },
                unit_qty: {
                  type: SchemaType.NUMBER,
                  description:
                    "Jumlah porsi dalam satuan default makanan tersebut (cth: 0.5, 1, 1.5, atau 2).",
                },
                cooking_method: {
                  type: SchemaType.STRING,
                  format: "enum",
                  enum: [...COOKING_METHOD_ENUM],
                },
              },
            },
          },
        },
      },
    },
  },
};

const GeminiStructuredReplySchema = z.object({
  reply: z.string().min(3),
  should_show_menus: z.boolean(),
  recommended_packages: z
    .array(
      z.object({
        title: z.string().min(2).max(120),
        reason: z.string().min(3).max(240),
        meal_type: z.enum(MEAL_TYPE_ENUM).catch("makan_malam"),
        items: z
          .array(
            z.object({
              food_id: z.string().min(1),
              unit_qty: z.number().min(0.25).max(6).catch(1),
              cooking_method: z
                .enum(COOKING_METHOD_ENUM)
                .catch("kukus_rebus"),
            })
          )
          .min(1)
          .max(5),
      })
    )
    .max(2)
    .default([]),
});

async function loadTkpiCatalog(): Promise<TkpiFood[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return getRuntimeTkpiCatalog();
  }
  try {
    const { data, error } = await supabase
      .from("food_catalog")
      .select("*")
      .order("name", { ascending: true });
    if (error || !data || data.length === 0) {
      return getRuntimeTkpiCatalog();
    }
    return data.map((row: Record<string, unknown>) => ({
      id: String(row.id),
      name: String(row.name),
      aliases: Array.isArray(row.aliases) ? row.aliases.map(String) : [],
      category: row.category as TkpiFood["category"],
      kcal_per_100g: Number(row.kcal_per_100g),
      protein_per_100g: Number(row.protein_per_100g),
      carbs_per_100g: Number(row.carbs_per_100g),
      fat_per_100g: Number(row.fat_per_100g),
      default_unit_type: row.default_unit_type as TkpiFood["default_unit_type"],
      grams_per_unit: Number(row.grams_per_unit),
    }));
  } catch {
    return getRuntimeTkpiCatalog();
  }
}

/**
 * Konversi pilihan item TKPI menjadi angka gizi 100% deterministik (NO AI MATH)
 * menggunakan src/lib/nutrition-engine.ts.
 */
function hydrateDeterministicPackage(params: {
  pkgIndex: number;
  title: string;
  reason: string;
  mealType: MealType;
  rawItems: Array<{
    food_id: string;
    unit_qty: number;
    cooking_method: CookingMethod;
  }>;
  catalog: TkpiFood[];
}): TakaRecommendedPackage | null {
  const byId = new Map(params.catalog.map((f) => [f.id, f]));
  const calculatedList = [];
  const portionParts: string[] = [];

  for (let i = 0; i < params.rawItems.length; i++) {
    const raw = params.rawItems[i];
    if (!raw) continue;
    const matchedFood =
      byId.get(raw.food_id) ??
      matchTkpiFood(raw.food_id, "protein_hewani", params.catalog).food;
    if (!matchedFood) continue;

    const safeQty = Math.min(4, Math.max(0.5, roundToOneDecimal(raw.unit_qty)));
    const calc = buildCalculatedItem({
      clientId: `taka-pkg-${params.pkgIndex}-${i}`,
      food: matchedFood,
      cookingMethod: raw.cooking_method,
      portionUnitType: matchedFood.default_unit_type,
      unitQty: safeQty,
    });

    calculatedList.push(calc);
    portionParts.push(
      `${safeQty} ${matchedFood.default_unit_type} ${matchedFood.name} (${Math.round(calc.grams)}g)`
    );
  }

  if (calculatedList.length === 0) return null;

  const totals = sumMealMacros(calculatedList);

  return {
    id: `pkg-${Date.now()}-${params.pkgIndex}`,
    title: params.title,
    portion_note: portionParts.join(" + "),
    reason: params.reason,
    meal_type: params.mealType,
    kcal: totals.kcal,
    protein_g: totals.protein_g,
    carbs_g: totals.carbs_g,
    fat_g: totals.fat_g,
    hidden_kcal: totals.hidden_kcal,
    items: calculatedList.map((c) => ({
      tkpi_food_id: c.tkpi_food_id,
      display_name: c.display_name,
      cooking_method: c.cooking_method,
      grams: c.grams,
      kcal: c.total_macro.kcal,
      protein_g: c.total_macro.protein_g,
      carbs_g: c.total_macro.carbs_g,
      fat_g: c.total_macro.fat_g,
      hidden_kcal: c.hidden_kcal,
    })),
  };
}

/**
 * Normalisasi history agar selalu diawali role "user" dan bergantian "user" <-> "model"
 * sesuai kontrak ketat ChatSession di @google/generative-ai.
 */
function normalizeChatHistoryForGemini(
  history: Array<{ role: "user" | "assistant"; text: string }>
): Content[] {
  const trimmed = history.slice(-14);
  const normalized: Content[] = [];

  for (const turn of trimmed) {
    const cleanText = turn.text.trim();
    if (!cleanText) continue;
    const geminiRole: "user" | "model" =
      turn.role === "assistant" ? "model" : "user";

    if (normalized.length === 0 && geminiRole === "model") {
      // Lewati sapaan pembuka asisten di indeks 0 agar history valid dimulai dari user
      continue;
    }

    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === geminiRole) {
      const prevText = prev.parts.map((p) => ("text" in p ? p.text : "")).join("\n");
      prev.parts = [{ text: `${prevText}\n${cleanText}` }];
    } else {
      normalized.push({
        role: geminiRole,
        parts: [{ text: cleanText }],
      });
    }
  }

  // Pastikan item terakhir di history adalah "model" sebelum kita mengirim user message baru
  if (normalized.length > 0 && normalized[normalized.length - 1]?.role === "user") {
    normalized.pop();
  }

  return normalized;
}

function buildSystemInstruction(
  ctx: z.infer<typeof UserContextSchema>,
  catalog: TkpiFood[]
): string {
  const remainingKcal = Math.round(ctx.targetKcal - ctx.consumedKcal);
  const remainingProt = roundToOneDecimal(
    Math.max(0, ctx.targetProteinG - ctx.consumedProteinG)
  );
  const remainingCarbs = roundToOneDecimal(
    Math.max(0, ctx.targetCarbsG - ctx.consumedCarbsG)
  );
  const remainingFat = roundToOneDecimal(
    Math.max(0, ctx.targetFatG - ctx.consumedFatG)
  );
  const waterLiters = (ctx.hydrationMl / 1000).toFixed(2).replace(/\.?0+$/, "");
  const waterGoalLiters = (ctx.hydrationGoalMl / 1000)
    .toFixed(2)
    .replace(/\.?0+$/, "");

  const catalogLines = catalog
    .slice(0, 60)
    .map(
      (f) =>
        `${f.id} | ${f.name} (${f.category}, 1 ${f.default_unit_type}=${f.grams_per_unit}g)`
    )
    .join("\n");

  const modifierLines = Object.values(COOKING_MODIFIERS)
    .map((m) => `${m.method_key} (${m.label})`)
    .join(", ");

  return `Kamu adalah TAKA AI Coach, asisten konsultasi nutrisi makanan lokal Indonesia dan gaya hidup sehat di aplikasi TAKAR.

PERSONA & GAYA KOMUNIKASI:
- Ramah, suportif, santai, empatik, dan membumi ala coach nutrisi & kebugaran modern di Indonesia (bukan robot kaku dan tidak terdengar seperti template).
- Sapa user secara natural menggunakan namanya (${ctx.userName}) sesekali bila pas, tapi jangan mengulang sapaan pembuka yang sama di setiap balasan multi-turn.
- Berbasis sains gizi (TKPI, keseimbangan energi, sintesis protein otot, kualitas tidur/recovery, hidrasi, dan manajemen kalori minyak tersembunyi).
- Jawab pertanyaan secara spesifik dan mengalir sesuai konteks obrolan sebelumnya (bisa soal rekomendasi makan warteg/kos, cara kejar sisa protein, cek jajanan/minuman kekinian, jadwal olahraga, pola tidur & recovery, atau strategi defisit/surplus).
- Gunakan paragraf pendek atau poin ringkas agar nyaman dibaca di layar HP.

ATURAN ARSITEKTUR MUTLAK (NO AI MATH):
- JANGAN mengarang atau menebak angka kalori/makronutrisi mentah sendiri untuk paket menu baru.
- Saat merekomendasikan makanan konkret, set "should_show_menus": true dan susun 1 atau 2 paket di "recommended_packages" menggunakan "food_id" yang ADA di Katalog TKPI di bawah beserta "unit_qty" dan "cooking_method". Mesin deterministik TAKAR yang akan menghitung angka kkal & protein pastinya untuk kartu UI!
- Jika user bertanya topik non-menu (misal tips tidur nyenyak, recovery otot pegal/DOMS, stres, olahraga, atau minum air), jawab tuntas dengan hangat dan set "should_show_menus": false serta "recommended_packages": [].

KONTEKS REAL-TIME USER SAAT INI (${ctx.localTimeLabel}):
- Nama: ${ctx.userName} (${ctx.gender === "wanita" ? "Wanita" : "Pria"}, ${ctx.age} thn)
- Fisik: Berat ${ctx.weightKg} kg, Tinggi ${ctx.heightCm} cm, BMI ${ctx.bmi.toFixed(1)}
- Program Aktif: ${ctx.goal} | Streak Konsistensi: ${ctx.streakDays} hari
- Kalori Hari Ini: Masuk ${Math.round(ctx.consumedKcal)} kkal dari target ${Math.round(ctx.targetKcal)} kkal (${remainingKcal >= 0 ? `sisa ruang ${remainingKcal} kkal` : `lewat ${Math.abs(remainingKcal)} kkal`})
- Protein Hari Ini: Masuk ${roundToOneDecimal(ctx.consumedProteinG)}g dari target ${roundToOneDecimal(ctx.targetProteinG)}g (kurang ${remainingProt}g)
- Karbohidrat & Lemak: Karbo ${roundToOneDecimal(ctx.consumedCarbsG)}/${roundToOneDecimal(ctx.targetCarbsG)}g (sisa ${remainingCarbs}g) | Lemak ${roundToOneDecimal(ctx.consumedFatG)}/${roundToOneDecimal(ctx.targetFatG)}g (sisa ${remainingFat}g)
- Kalori Minyak/Bumbu Tersembunyi Hari Ini: ${Math.round(ctx.hiddenKcal)} kkal
- Hidrasi Air Putih Hari Ini: ${waterLiters}L dari target ${waterGoalLiters}L (${Math.round(ctx.hydrationMl / 250)} gelas)
- Makanan yang Sudah Dicatat Hari Ini: ${ctx.todayMealsSummary.length > 0 ? ctx.todayMealsSummary.join("; ") : "Belum ada makanan tercatat hari ini"}

METODE MASAK TERSEDIA (cooking_method):
${modifierLines}

DAFTAR KATALOG MAKANAN LOKAL TKPI (format: food_id | Nama (kategori, satuan)):
${catalogLines}`;
}

function buildSmartFallbackPackages(
  ctx: z.infer<typeof UserContextSchema>,
  catalog: TkpiFood[],
  mealTypeHint: MealType
): TakaRecommendedPackage[] {
  const candidates: Array<{
    title: string;
    reason: string;
    mealType: MealType;
    items: Array<{
      food_id: string;
      unit_qty: number;
      cooking_method: CookingMethod;
    }>;
  }> =
    ctx.goal === "Cutting"
      ? [
          {
            title: "Dada Ayam Bakar + Sayur Bayam Bening + 1/2 Nasi Merah",
            reason:
              "Tinggi protein tanpa tambahan minyak goreng supaya sisa kalorimu tetap aman.",
            mealType: mealTypeHint,
            items: [
              { food_id: "dada-ayam", unit_qty: 1, cooking_method: "panggang" },
              {
                food_id: "sayur-bayam",
                unit_qty: 1,
                cooking_method: "kukus_rebus",
              },
              {
                food_id: "nasi-merah",
                unit_qty: 0.5,
                cooking_method: "kukus_rebus",
              },
            ],
          },
          {
            title: "2 Telur Rebus + Tahu Putih Kukus",
            reason:
              "Opsi praktis anak kos/warteg buat kejar protein bersih dengan kalori hemat.",
            mealType: mealTypeHint,
            items: [
              {
                food_id: "telur-ayam",
                unit_qty: 2,
                cooking_method: "kukus_rebus",
              },
              {
                food_id: "tahu-putih",
                unit_qty: 2,
                cooking_method: "kukus_rebus",
              },
            ],
          },
        ]
      : ctx.goal === "Bulking"
        ? [
            {
              title: "Nasi Putih 1.5 Centong + Dada Ayam Panggang + 2 Tempe",
              reason:
                "Kombinasi karbohidrat bersih & protein padat buat dukung pemulihan dan massa otot.",
              mealType: mealTypeHint,
              items: [
                {
                  food_id: "nasi-putih",
                  unit_qty: 1.5,
                  cooking_method: "kukus_rebus",
                },
                {
                  food_id: "dada-ayam",
                  unit_qty: 1,
                  cooking_method: "panggang",
                },
                {
                  food_id: "tempe-kedelai",
                  unit_qty: 2,
                  cooking_method: "panggang",
                },
              ],
            },
            {
              title: "Lontong + Ikan Tongkol Balado Tipis + Telur Rebus",
              reason:
                "Padat energi dan mudah dicari saat butuh tambahan kalori berkualitas.",
              mealType: mealTypeHint,
              items: [
                {
                  food_id: "lontong",
                  unit_qty: 1.5,
                  cooking_method: "kukus_rebus",
                },
                {
                  food_id: "ikan-tongkol",
                  unit_qty: 1,
                  cooking_method: "panggang",
                },
                {
                  food_id: "telur-ayam",
                  unit_qty: 1,
                  cooking_method: "kukus_rebus",
                },
              ],
            },
          ]
        : [
            {
              title: "Dada Ayam Bakar + Tempe Panggang + 1 Centong Nasi",
              reason:
                "Rasio protein-ke-kalori seimbang untuk menjaga massa otot di program Rekomposisi.",
              mealType: mealTypeHint,
              items: [
                {
                  food_id: "dada-ayam",
                  unit_qty: 1,
                  cooking_method: "panggang",
                },
                {
                  food_id: "tempe-kedelai",
                  unit_qty: 1,
                  cooking_method: "panggang",
                },
                {
                  food_id: "nasi-putih",
                  unit_qty: 1,
                  cooking_method: "kukus_rebus",
                },
              ],
            },
            {
              title: "Ikan Kembung Bakar + Sayur Asem + Tahu Kukus",
              reason:
                "Kaya protein & omega alami tanpa serapan minyak berlebih.",
              mealType: mealTypeHint,
              items: [
                {
                  food_id: "ikan-kembung",
                  unit_qty: 1,
                  cooking_method: "panggang",
                },
                {
                  food_id: "sayur-asem",
                  unit_qty: 1,
                  cooking_method: "kukus_rebus",
                },
                {
                  food_id: "tahu-putih",
                  unit_qty: 1,
                  cooking_method: "kukus_rebus",
                },
              ],
            },
          ];

  return candidates
    .map((c, idx) =>
      hydrateDeterministicPackage({
        pkgIndex: idx,
        title: c.title,
        reason: c.reason,
        mealType: c.mealType,
        rawItems: c.items,
        catalog,
      })
    )
    .filter((p): p is TakaRecommendedPackage => p !== null);
}

function buildContextualFallbackResponse(params: {
  message: string;
  ctx: z.infer<typeof UserContextSchema>;
  catalog: TkpiFood[];
  source: "fallback_no_key" | "fallback_error";
  notice?: string;
}): TakaChatApiResponse {
  const { message, ctx, catalog, source, notice } = params;
  const lower = message.toLowerCase();
  const remKcal = Math.max(0, Math.round(ctx.targetKcal - ctx.consumedKcal));
  const remProt = roundToOneDecimal(
    Math.max(0, ctx.targetProteinG - ctx.consumedProteinG)
  );
  const waterRemMl = Math.max(0, ctx.hydrationGoalMl - ctx.hydrationMl);

  if (
    lower.includes("tidur") ||
    lower.includes("recovery") ||
    lower.includes("begadang") ||
    lower.includes("istirahat")
  ) {
    return {
      reply: `Buat dukung program ${ctx.goal}-mu, kualitas tidur itu krusial banget, ${ctx.userName}! Saat tidur nyenyak (7–8 jam), hormon pemulihan otot bekerja maksimal dan hormon pemicu lapar (ghrelin) lebih terkendali keesokan harinya.\n\nTips praktis malam ini:\n• Beri jeda makan besar sekitar 2–3 jam sebelum rebahan supaya pencernaan tenang.\n• Kamu masih kurang sekitar ${(waterRemMl / 1000).toFixed(1)}L air hari ini — cicil minum sekarang, lalu kurangi minum berlebihan 45 menit sebelum tidur biar tidak terbangun.\n• Redupkan layar HP 30 menit sebelum tidur supaya ritme sirkadianmu cepat rileks.`,
      should_show_menus: false,
      menus: [],
      source,
      notice,
    };
  }

  if (
    lower.includes("jajanan") ||
    lower.includes("gorengan") ||
    lower.includes("boba") ||
    lower.includes("kopi") ||
    lower.includes("cemilan") ||
    lower.includes("camilan")
  ) {
    const snackMenus = buildSmartFallbackPackages(ctx, catalog, "camilan").slice(
      0,
      1
    );
    return {
      reply: `Boleh banget sesekali jajan kok ${ctx.userName}, kuncinya di porsi & metode olahnya! Sekadar gambaran dari pengali minyak TAKAR, lauk atau jajanan **goreng tepung** bisa menyumbang ekstra minyak/tepung signifikan dibanding rebus atau panggang.\n\nKarena hari ini kamu masih punya ruang **${remKcal.toLocaleString("id-ID")} kkal** dan butuh **${remProt}g protein**, kalau lagi pengen ngemil sore/malam, pilih camilan berprotein seperti telur rebus, tahu/tempe kukus bumbu kecap tipis, atau kopi susu *less sugar* supaya target ${ctx.goal} tetap aman!`,
      should_show_menus: snackMenus.length > 0,
      menus: snackMenus,
      source,
      notice,
    };
  }

  if (lower.includes("protein") || lower.includes("kejar")) {
    const protMenus = buildSmartFallbackPackages(ctx, catalog, "makan_malam");
    return {
      reply: `Saat ini protein harianmu baru masuk **${roundToOneDecimal(ctx.consumedProteinG)}g** dari target **${roundToOneDecimal(ctx.targetProteinG)}g** (masih kurang **${remProt}g**), dengan sisa budget kalori **${remKcal.toLocaleString("id-ID")} kkal**.\n\nTrik paling efisien buat kejar sisa protein tanpa bikin kalori meledak adalah fokus ke sumber *lean protein* lokal yang dibakar, dikukus, atau direbus (seperti dada ayam, ikan tongkol/kembung, putih/utuh telur rebus, dan tahu/tempe kukus). Ini 2 paket terkalibrasi TKPI yang langsung bisa kamu catat:`,
      should_show_menus: true,
      menus: protMenus,
      source,
      notice,
    };
  }

  const mealTypeHint: MealType = lower.includes("sarapan")
    ? "sarapan"
    : lower.includes("siang")
      ? "makan_siang"
      : "makan_malam";
  const menus = buildSmartFallbackPackages(ctx, catalog, mealTypeHint);

  return {
    reply: `Halo ${ctx.userName}! Melihat progres ${ctx.goal} kamu hari ini, sudah masuk **${Math.round(ctx.consumedKcal).toLocaleString("id-ID")} kkal** & **${roundToOneDecimal(ctx.consumedProteinG)}g protein** — jadi kamu masih punya ruang **${remKcal.toLocaleString("id-ID")} kkal** dan butuh **${remProt}g protein** lagi.\n\nSupaya kenyang nyaman tanpa tambahan kalori minyak berlebih (saat ini minyak tersembunyi hari ini ${Math.round(ctx.hiddenKcal)} kkal), aku pilihkan kombinasi lauk lokal berbasis TKPI di bawah ini. Mau kita sesuaikan dengan stok lauk yang ada di dekatmu?`,
    should_show_menus: true,
    menus,
    source,
    notice,
  };
}

export async function POST(request: Request) {
  let parsedBody: z.infer<typeof TakaChatRequestSchema> | null = null;
  const catalog = await loadTkpiCatalog();

  try {
    const rawBody: unknown = await request.json();
    const parsed = TakaChatRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Format pesan atau konteks nutrisi tidak valid." },
        { status: 400 }
      );
    }

    parsedBody = parsed.data;
    const { message, history, context } = parsedBody;

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        buildContextualFallbackResponse({
          message,
          ctx: context,
          catalog,
          source: "fallback_no_key",
          notice:
            "Mode Lokal Aktif — isi GEMINI_API_KEY di .env.local untuk mengaktifkan percakapan penuh Gemini 2.5 Flash.",
        })
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      systemInstruction: buildSystemInstruction(context, catalog),
      generationConfig: {
        temperature: 0.65,
        topP: 0.9,
        maxOutputTokens: 1200,
        responseMimeType: "application/json",
        responseSchema: GEMINI_TAKA_RESPONSE_SCHEMA,
      },
    });

    const geminiHistory = normalizeChatHistoryForGemini(history);
    const chatSession = model.startChat({
      history: geminiHistory,
    });

    const result = await chatSession.sendMessage(message);
    const rawText = result.response.text().trim();

    if (!rawText) {
      throw new Error("Respons kosong dari Gemini.");
    }

    const parsedJson: unknown = JSON.parse(rawText);
    const validated = GeminiStructuredReplySchema.safeParse(parsedJson);

    if (!validated.success) {
      throw new Error("Struktur JSON Gemini tidak sesuai skema.");
    }

    const aiData = validated.data;
    const hydratedMenus = aiData.should_show_menus
      ? aiData.recommended_packages
          .map((pkg, idx) =>
            hydrateDeterministicPackage({
              pkgIndex: idx,
              title: pkg.title,
              reason: pkg.reason,
              mealType: pkg.meal_type,
              rawItems: pkg.items,
              catalog,
            })
          )
          .filter((p): p is TakaRecommendedPackage => p !== null)
      : [];

    const payload: TakaChatApiResponse = {
      reply: aiData.reply,
      should_show_menus: aiData.should_show_menus && hydratedMenus.length > 0,
      menus: hydratedMenus,
      source: "gemini_2_5_flash",
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[TAKA AI Route Error]", err);
    const fallbackCtx =
      parsedBody?.context ?? UserContextSchema.parse({ userName: "Sobat" });
    const fallbackMsg = parsedBody?.message ?? "Rekomendasi menu sehat hari ini";

    return NextResponse.json(
      buildContextualFallbackResponse({
        message: fallbackMsg,
        ctx: fallbackCtx,
        catalog,
        source: "fallback_error",
        notice:
          "Koneksi ke Gemini sedang sibuk — menampilkan saran terkalibrasi lokal TKPI.",
      })
    );
  }
}
