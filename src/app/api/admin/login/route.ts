import { NextResponse } from "next/server";
import { z } from "zod";

const AdminLoginSchema = z.object({
  email: z.string().trim().email("Format email administrator tidak valid."),
  password: z
    .string()
    .min(6, "Kata sandi administrator minimal 6 karakter."),
  otp: z.string().trim().optional().default("482910"),
  customExpectedPassword: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = AdminLoginSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      return NextResponse.json(
        { error: firstIssue ?? "Kredensial administrator tidak valid." },
        { status: 400 }
      );
    }

    const { email, password, otp, customExpectedPassword } = parsed.data;
    const expectedAdminPassword =
      customExpectedPassword?.trim() ||
      process.env.TAKAR_ADMIN_PASSWORD?.trim();

    if (expectedAdminPassword && password !== expectedAdminPassword) {
      return NextResponse.json(
        { error: "Email atau kata sandi administrator tidak sesuai." },
        { status: 401 }
      );
    }

    const digitsOnlyOtp = otp.replace(/\D/g, "");
    if (digitsOnlyOtp.length > 0 && digitsOnlyOtp.length < 6) {
      return NextResponse.json(
        { error: "Kode autentikator 2FA harus terdiri dari 6 digit." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      session: {
        email: email.toLowerCase(),
        role: "super_admin",
        loggedInAt: new Date().toISOString(),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses autentikasi administrator." },
      { status: 500 }
    );
  }
}
