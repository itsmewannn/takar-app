import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminContext } from "@/lib/supabase/server";

const UpdateManagedUserSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(1).max(80),
  role: z.enum(["user", "admin"]).optional(),
  goal_program: z.enum(["cutting", "bulking", "rekomposisi"]).optional(),
  target_kcal: z.number().int().min(800).max(8000).optional(),
  target_protein_g: z.number().int().min(30).max(500).optional(),
  avatar_preset: z.string().max(50).optional(),
});

export async function GET(request: Request) {
  const adminCtx = await getAuthenticatedAdminContext(request);
  if (!adminCtx?.supabase) {
    return NextResponse.json(
      { error: "Akses ditolak: membutuhkan akun dengan role = 'admin'." },
      { status: 403 }
    );
  }

  const { data, error } = await adminCtx.supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (error || !data) {
    return NextResponse.json(
      { error: "Gagal memuat daftar profil pengguna." },
      { status: 500 }
    );
  }

  return NextResponse.json({ profiles: data, source: "supabase" });
}

export async function PUT(request: Request) {
  const adminCtx = await getAuthenticatedAdminContext(request);
  if (!adminCtx?.supabase) {
    return NextResponse.json(
      { error: "Akses ditolak: membutuhkan akun dengan role = 'admin'." },
      { status: 403 }
    );
  }

  try {
    const rawBody: unknown = await request.json();
    const parsed = UpdateManagedUserSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data pembaruan profil user tidak valid." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const { data, error } = await adminCtx.supabase
      .from("profiles")
      .update({
        full_name: input.full_name,
        display_name: input.full_name,
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.goal_program !== undefined
          ? { goal_program: input.goal_program }
          : {}),
        ...(input.target_kcal !== undefined
          ? { target_kcal: input.target_kcal }
          : {}),
        ...(input.target_protein_g !== undefined
          ? { target_protein_g: input.target_protein_g }
          : {}),
        ...(input.avatar_preset !== undefined
          ? { avatar_preset: input.avatar_preset }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "Gagal memperbarui profil pengguna di Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: data, source: "supabase" });
  } catch {
    return NextResponse.json(
      { error: "Terjadi gangguan saat memperbarui profil pengguna." },
      { status: 500 }
    );
  }
}
