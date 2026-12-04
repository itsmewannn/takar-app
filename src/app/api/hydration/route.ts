import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedRequestContext } from "@/lib/supabase/server";

const UpsertHydrationSchema = z.object({
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount_ml: z.number().int().min(0).max(15000),
  goal_ml: z.number().int().min(500).max(15000).optional().default(2500),
});

export async function GET(request: Request) {
  const auth = await getAuthenticatedRequestContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 }
    );
  }

  const { supabase, userId } = auth;
  const { searchParams } = new URL(request.url);
  const dateParam =
    searchParams.get("date") ?? new Date().toISOString().slice(0, 10);

  if (!supabase) {
    return NextResponse.json({
      hydration: null,
      source: "local_fallback",
    });
  }

  const { data, error } = await supabase
    .from("hydration_logs")
    .select("*")
    .eq("user_id", userId)
    .eq("log_date", dateParam)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({
      hydration: null,
      source: "supabase",
    });
  }

  return NextResponse.json({
    hydration: {
      id: String(data.id),
      user_id: String(data.user_id),
      log_date: String(data.log_date),
      amount_ml: Number(data.amount_ml),
      goal_ml: Number(data.goal_ml),
    },
    source: "supabase",
  });
}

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
    const rawBody: unknown = await request.json();
    const parsed = UpsertHydrationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parameter hidrasi tidak valid." },
        { status: 400 }
      );
    }

    const { log_date, amount_ml, goal_ml } = parsed.data;

    if (!supabase) {
      return NextResponse.json({
        hydration: { user_id: userId, log_date, amount_ml, goal_ml },
        source: "local_fallback",
      });
    }

    const { data, error } = await supabase
      .from("hydration_logs")
      .upsert(
        {
          user_id: userId,
          log_date,
          amount_ml,
          goal_ml,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,log_date" }
      )
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({
        hydration: { user_id: userId, log_date, amount_ml, goal_ml },
        source: "local_fallback",
      });
    }

    return NextResponse.json({
      hydration: {
        id: String(data.id),
        user_id: String(data.user_id),
        log_date: String(data.log_date),
        amount_ml: Number(data.amount_ml),
        goal_ml: Number(data.goal_ml),
      },
      source: "supabase",
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan log hidrasi." },
      { status: 500 }
    );
  }
}
