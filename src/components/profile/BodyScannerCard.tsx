"use client";

import * as React from "react";
import {
  Activity,
  Check,
  Flame,
  Loader2,
  Scale,
  Shield,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  ACTIVITY_MULTIPLIERS,
  calculateBodyMetricsAndTargets,
} from "@/lib/body-profile-engine";
import type {
  ActivityLevelType,
  GenderType,
  GoalProgramType,
  UserProfileRow,
} from "@/types/database.types";

export interface BodyScannerSaveInput {
  gender: GenderType;
  age: number;
  weight_kg: number;
  height_cm: number;
  activity_level: ActivityLevelType;
  goal_program: GoalProgramType;
}

export interface BodyScannerCardProps {
  initialProfile?: Partial<UserProfileRow>;
  onSave: (input: BodyScannerSaveInput) => Promise<void>;
  submitLabel?: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function formatBmiCategoryId(cat: string): string {
  if (cat === "Underweight") return "Kurus";
  if (cat === "Overweight") return "Berlebih";
  if (cat === "Obese") return "Obesitas";
  return "Ideal";
}

export function BodyScannerCard({
  initialProfile,
  onSave,
  submitLabel = "Simpan Profil & Hitung Target",
}: BodyScannerCardProps) {
  const rawUid = React.useId().replace(/:/g, "");

  const [gender, setGender] = React.useState<GenderType>(
    initialProfile?.gender ?? "wanita"
  );
  const [age, setAge] = React.useState<number>(initialProfile?.age ?? 25);
  const [weightKg, setWeightKg] = React.useState<number>(
    initialProfile?.weight_kg ?? 68
  );
  const [heightCm, setHeightCm] = React.useState<number>(
    initialProfile?.height_cm ?? 170
  );
  const [activityLevel, setActivityLevel] = React.useState<ActivityLevelType>(
    initialProfile?.activity_level ?? "moderate"
  );
  const [goalProgram, setGoalProgram] = React.useState<GoalProgramType>(
    initialProfile?.goal_program ?? "rekomposisi"
  );
  const [saving, setSaving] = React.useState(false);
  const [savedToast, setSavedToast] = React.useState(false);

  React.useEffect(() => {
    if (!initialProfile) return;
    if (initialProfile.gender) setGender(initialProfile.gender);
    if (initialProfile.age) setAge(initialProfile.age);
    if (initialProfile.weight_kg) setWeightKg(initialProfile.weight_kg);
    if (initialProfile.height_cm) setHeightCm(initialProfile.height_cm);
    if (initialProfile.activity_level)
      setActivityLevel(initialProfile.activity_level);
    if (initialProfile.goal_program) setGoalProgram(initialProfile.goal_program);
  }, [
    initialProfile?.gender,
    initialProfile?.age,
    initialProfile?.weight_kg,
    initialProfile?.height_cm,
    initialProfile?.activity_level,
    initialProfile?.goal_program,
    initialProfile,
  ]);

  const metrics = React.useMemo(
    () =>
      calculateBodyMetricsAndTargets({
        gender,
        age,
        weightKg,
        heightCm,
        activityLevel,
        goalProgram,
      }),
    [gender, age, weightKg, heightCm, activityLevel, goalProgram]
  );

  const programPreviews = React.useMemo(() => {
    return {
      cutting: calculateBodyMetricsAndTargets({
        gender,
        age,
        weightKg,
        heightCm,
        activityLevel,
        goalProgram: "cutting",
      }),
      rekomposisi: calculateBodyMetricsAndTargets({
        gender,
        age,
        weightKg,
        heightCm,
        activityLevel,
        goalProgram: "rekomposisi",
      }),
      bulking: calculateBodyMetricsAndTargets({
        gender,
        age,
        weightKg,
        heightCm,
        activityLevel,
        goalProgram: "bulking",
      }),
    };
  }, [gender, age, weightKg, heightCm, activityLevel]);

  // Proporsi visual karakter 3D responsif terhadap perubahan BMI & tinggi badan
  const widthScale = clamp(0.92 + ((metrics.bmi - 22) / 18) * 0.2, 0.88, 1.16);
  const heightScale = clamp(0.92 + ((heightCm - 165) / 55) * 0.12, 0.89, 1.07);

  const weightProgressPct = clamp(((weightKg - 35) / (150 - 35)) * 100, 0, 100);
  const heightProgressPct = clamp(((heightCm - 135) / (210 - 135)) * 100, 0, 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedToast(false);
    try {
      await onSave({
        gender,
        age,
        weight_kg: weightKg,
        height_cm: heightCm,
        activity_level: activityLevel,
        goal_program: goalProgram,
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2600);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {/* ====================================================================
          STAGE 1: DEEP PURPLE-DARK 3D BIO-SCANNER CARD (#131022)
          ==================================================================== */}
      <section className="relative overflow-hidden rounded-[30px] border border-[#2A2346] bg-[#131022] p-5 text-white shadow-[0_22px_54px_rgba(8,5,22,0.58)]">
        {/* Soft Pastel Purple Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[38%] h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#B8A4FF]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[62%] h-40 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF85B3]/12 blur-3xl"
        />

        {/* Header Scanner: Pill Lavender "3D BIO-SCANNER" & Toggle Pria/Wanita Soft Pink */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#B8A4FF] px-3.5 py-1.5 text-[#111111] shadow-[0_6px_18px_rgba(184,164,255,0.28)]">
            <span className="h-2 w-2 rounded-full bg-white" />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#111111]">
              3D BIO-SCANNER
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-full border border-[#30294E] bg-[#1E1933] p-1">
            <button
              type="button"
              onClick={() => setGender("pria")}
              className={[
                "rounded-full px-3.5 py-1 text-[12px] transition-all duration-200",
                gender === "pria"
                  ? "bg-[#FF85B3] font-extrabold text-[#111111] shadow-[0_4px_14px_rgba(255,133,179,0.4)]"
                  : "font-semibold text-[#A7A0C4] hover:text-white",
              ].join(" ")}
            >
              Pria
            </button>
            <button
              type="button"
              onClick={() => setGender("wanita")}
              className={[
                "rounded-full px-3.5 py-1 text-[12px] transition-all duration-200",
                gender === "wanita"
                  ? "bg-[#FF85B3] font-extrabold text-[#111111] shadow-[0_4px_14px_rgba(255,133,179,0.4)]"
                  : "font-semibold text-[#A7A0C4] hover:text-white",
              ].join(" ")}
            >
              Wanita
            </button>
          </div>
        </div>

        {/* ==================================================================
            VISUAL 3D CARTOON AVATAR + PLATFORM 3D UNGU PASTEL + CALLOUT METRIK
            ================================================================== */}
        <div className="relative z-10 mx-auto mt-3 h-[304px] w-full max-w-[356px] select-none">
          {/* Panggung 3D Platform Ungu Pastel Bercahaya (SVG Bawah) */}
          <svg
            viewBox="0 0 356 120"
            className="pointer-events-none absolute bottom-5 left-0 h-[112px] w-full"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient
                id={`${rawUid}-plat-glow`}
                cx="50%"
                cy="52%"
                r="50%"
              >
                <stop offset="0%" stopColor="#E9D5FF" stopOpacity="0.48" />
                <stop offset="55%" stopColor="#B8A4FF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#B8A4FF" stopOpacity="0" />
              </radialGradient>

              <linearGradient
                id={`${rawUid}-plat-side`}
                x1="88"
                y1="56"
                x2="268"
                y2="82"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#7E67D4" />
                <stop offset="50%" stopColor="#B8A4FF" />
                <stop offset="100%" stopColor="#7059C4" />
              </linearGradient>

              <linearGradient
                id={`${rawUid}-plat-top`}
                x1="178"
                y1="38"
                x2="178"
                y2="74"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#E4D7FF" />
                <stop offset="55%" stopColor="#B8A4FF" />
                <stop offset="100%" stopColor="#9B82F3" />
              </linearGradient>
            </defs>

            {/* Aura Ungu Lembut di Bawah Podium */}
            <ellipse
              cx="178"
              cy="72"
              rx="116"
              ry="34"
              fill={`url(#${rawUid}-plat-glow)`}
            />

            {/* Cincin Orbit Putus-Putus Luar */}
            <ellipse
              cx="178"
              cy="69"
              rx="102"
              ry="26"
              stroke="#C4B5FD"
              strokeOpacity="0.65"
              strokeWidth="1.6"
              strokeDasharray="10 8"
              className="animate-scanner-ring"
            />

            {/* Silinder Bawah Podium 3D */}
            <path
              d="M98 62 L98 73 A80 20 0 0 0 258 73 L258 62 Z"
              fill={`url(#${rawUid}-plat-side)`}
            />
            <ellipse
              cx="178"
              cy="62"
              rx="80"
              ry="20"
              fill={`url(#${rawUid}-plat-top)`}
              stroke="#F3E8FF"
              strokeWidth="1.4"
            />

            {/* Cincin Cahaya Neon-Pastel Pink-Ungu di Atas Podium */}
            <path
              d="M112 54 L112 61 A66 15.5 0 0 0 244 61 L244 54 Z"
              fill="#9077E6"
            />
            <ellipse
              cx="178"
              cy="54"
              rx="66"
              ry="15.5"
              fill="#C7B6FF"
              stroke="#FFE4F2"
              strokeWidth="1.8"
            />
            <ellipse
              cx="178"
              cy="54"
              rx="50"
              ry="11"
              stroke="#FF85B3"
              strokeOpacity="0.85"
              strokeWidth="1.6"
            />
          </svg>

          {/* Karakter 3D Ramah Berdiri di Atas Platform */}
          <div className="pointer-events-none absolute inset-x-0 bottom-[42px] flex justify-center">
            <img
              key={gender}
              src={
                gender === "wanita"
                  ? "/assets/3d/bio-female.png"
                  : "/assets/3d/bio-male.png"
              }
              alt={
                gender === "wanita"
                  ? "Karakter 3D Bio-Scanner Wanita"
                  : "Karakter 3D Bio-Scanner Pria"
              }
              style={{
                transform: `scale(${widthScale.toFixed(3)}, ${heightScale.toFixed(3)})`,
                transformOrigin: "bottom center",
                transition: "transform 180ms ease-out",
              }}
              className="h-[222px] w-auto object-contain drop-shadow-[0_14px_20px_rgba(14,11,26,0.62)]"
            />
          </div>

          {/* Overlay Garis & Titik Penunjuk Metrik Pastel (Mint, Warm Yellow, Soft Pink) */}
          <svg
            viewBox="0 0 356 304"
            className="pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            {/* 1. Kiri Atas: INDEKS BMI (Mint #6EE7B7) */}
            <polyline
              points="132,102 96,74 10,74"
              stroke="#6EE7B7"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx="132"
              cy="102"
              r="6.5"
              fill="#6EE7B7"
              fillOpacity="0.28"
            />
            <circle
              cx="132"
              cy="102"
              r="3.8"
              fill="#FFFFFF"
              stroke="#6EE7B7"
              strokeWidth="2.2"
            />

            {/* 2. Kanan Tengah: ESTIMASI TDEE (Warm Yellow #FFC145) */}
            <polyline
              points="212,155 246,132 346,132"
              stroke="#FFC145"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx="212"
              cy="155"
              r="6.5"
              fill="#FFC145"
              fillOpacity="0.28"
            />
            <circle
              cx="212"
              cy="155"
              r="3.8"
              fill="#FFFFFF"
              stroke="#FFC145"
              strokeWidth="2.2"
            />

            {/* 3. Kanan Bawah: METABOLISME BMR (Soft Pink #FF85B3) */}
            <polyline
              points="214,190 250,214 346,214"
              stroke="#FF85B3"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx="214"
              cy="190"
              r="6.5"
              fill="#FF85B3"
              fillOpacity="0.28"
            />
            <circle
              cx="214"
              cy="190"
              r="3.8"
              fill="#FFFFFF"
              stroke="#FF85B3"
              strokeWidth="2.2"
            />
          </svg>

          {/* Label Callout 1: INDEKS BMI (Mint #6EE7B7) */}
          <div className="absolute left-2.5 top-[34px] text-left">
            <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#9E97BC]">
              INDEKS BMI
            </p>
            <p className="font-mono text-[13.5px] font-extrabold tabular-nums text-[#6EE7B7]">
              {metrics.bmi.toFixed(1)}{" "}
              <span className="font-sans text-[12.5px] font-extrabold">
                {formatBmiCategoryId(metrics.bmiCategory)}
              </span>
            </p>
          </div>

          {/* Label Callout 2: ESTIMASI TDEE (Warm Yellow #FFC145) */}
          <div className="absolute right-2.5 top-[92px] text-right">
            <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#9E97BC]">
              ESTIMASI TDEE
            </p>
            <p className="font-mono text-[13.5px] font-extrabold tabular-nums text-[#FFC145]">
              {metrics.tdeeKcal.toLocaleString("id-ID")} kkal
            </p>
          </div>

          {/* Label Callout 3: METABOLISME BMR (Soft Pink #FF85B3) */}
          <div className="absolute right-2.5 top-[174px] text-right">
            <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#9E97BC]">
              METABOLISME BMR
            </p>
            <p className="font-mono text-[13.5px] font-extrabold tabular-nums text-[#FF85B3]">
              {metrics.bmrKcal.toLocaleString("id-ID")} kkal
            </p>
          </div>

          {/* Teks Bawah Podium */}
          <p className="absolute inset-x-0 bottom-0 text-center font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#E879A9]">
            360° HOLOGRAPHIC PLATFORM
          </p>
        </div>

        {/* ==================================================================
            SLIDER INPUT (BERAT BADAN, TINGGI BADAN, USIA & AKTIVITAS)
            ================================================================== */}
        <div className="relative z-10 mt-3 space-y-4 rounded-[24px] border border-[#2B2446] bg-[#19152B] p-4">
          {/* Berat Badan */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#DFDCF0]">
                <Scale className="h-4 w-4 text-[#B8A4FF]" strokeWidth={2} />
                <span>Berat Badan</span>
              </span>
              <span className="font-mono text-[15.5px] font-extrabold tabular-nums text-[#C4B5FD]">
                {weightKg.toFixed(1)} kg
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={150}
              step={0.5}
              value={weightKg}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              aria-label="Slider Berat Badan dalam kilogram"
              style={{
                background: `linear-gradient(90deg, #B8A4FF 0%, #FF85B3 ${weightProgressPct}%, rgba(255,255,255,0.10) ${weightProgressPct}%)`,
              }}
              className="takar-slider w-full"
            />
          </div>

          {/* Tinggi Badan */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#DFDCF0]">
                Tinggi Badan
              </span>
              <span className="font-mono text-[15.5px] font-extrabold tabular-nums text-[#C4B5FD]">
                {heightCm} cm
              </span>
            </div>
            <input
              type="range"
              min={135}
              max={210}
              step={1}
              value={heightCm}
              onChange={(e) => setHeightCm(Number(e.target.value))}
              aria-label="Slider Tinggi Badan dalam sentimeter"
              style={{
                background: `linear-gradient(90deg, #B8A4FF 0%, #FF85B3 ${heightProgressPct}%, rgba(255,255,255,0.10) ${heightProgressPct}%)`,
              }}
              className="takar-slider w-full"
            />
          </div>

          {/* Usia & Aktivitas Harian */}
          <div className="grid grid-cols-[94px_1fr] gap-2.5 pt-0.5">
            <label className="rounded-2xl border border-[#2C2548] bg-[#120F20] px-3 py-2">
              <span className="block text-[10.5px] font-semibold text-[#9E97BC]">
                Usia (thn)
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={12}
                max={95}
                value={age || ""}
                onChange={(e) =>
                  setAge(
                    clamp(Number.parseInt(e.target.value || "25", 10), 12, 95)
                  )
                }
                className="mt-0.5 w-full bg-transparent font-mono text-[15px] font-extrabold tabular-nums text-[#FF85B3] focus:outline-none"
              />
            </label>

            <div className="rounded-2xl border border-[#2C2548] bg-[#120F20] px-3 py-2">
              <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[#9E97BC]">
                <Activity
                  className="h-3.5 w-3.5 text-[#FF85B3]"
                  strokeWidth={2}
                />
                <span>Aktivitas Fisik</span>
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {(
                  Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevelType[]
                ).map((actKey) => {
                  const isAct = activityLevel === actKey;
                  return (
                    <button
                      key={actKey}
                      type="button"
                      onClick={() => setActivityLevel(actKey)}
                      className={[
                        "rounded-full py-1 text-[10.5px] transition-all duration-150",
                        isAct
                          ? "bg-[#B8A4FF] font-extrabold text-[#111111] shadow-sm"
                          : "font-semibold text-[#B4AECB] hover:bg-white/10 hover:text-white",
                      ].join(" ")}
                    >
                      {ACTIVITY_MULTIPLIERS[actKey].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          STAGE 2: KARTU PILIHAN PROGRAM (DARK SURFACE + HIGHLIGHT PASTEL)
          ==================================================================== */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-extrabold text-white">
            Pilih Program Makan
          </h2>
          <span className="font-mono text-[11px] font-semibold text-[#9E97BC]">
            Rumus Mifflin-St Jeor
          </span>
        </div>

        <div className="space-y-3">
          {/* 1. Diet / Cutting */}
          {(() => {
            const active = goalProgram === "cutting";
            const preview = programPreviews.cutting;
            return (
              <button
                type="button"
                onClick={() => setGoalProgram("cutting")}
                className={[
                  "w-full rounded-[26px] border p-4 text-left transition-all duration-200",
                  active
                    ? "border-[#FF85B3] bg-[#1B1630] shadow-[0_12px_28px_rgba(255,133,179,0.16)]"
                    : "border-[#262040] bg-[#151224] hover:border-[#3A3160]",
                ].join(" ")}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#FF85B3]/15 text-[#FF85B3] ring-1 ring-[#FF85B3]/35">
                    <TrendingDown className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15.5px] font-extrabold text-white">
                        Diet / Cutting
                      </span>
                      <span className="rounded-full bg-[#272140] px-2.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[#FF85B3]">
                        -350 kkal
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#A39DC0]">
                      Defisit kalori terukur dengan protein tinggi (2.1g/kg)
                      untuk memangkas lemak sambil menjaga otot.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#0D0A18] px-3.5 py-2.5 font-mono text-[12.5px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
                    <Flame
                      className="h-4 w-4 fill-[#FF7A45] text-[#FFC145]"
                      strokeWidth={2}
                    />
                    <span>
                      {preview.targetKcal.toLocaleString("id-ID")} kkal/hari
                    </span>
                  </span>
                  <span className="font-extrabold text-[#FF85B3]">
                    Target {preview.targetProteinG}g Protein
                  </span>
                </div>
              </button>
            );
          })()}

          {/* 2. Rekomposisi (Maintenance) */}
          {(() => {
            const active = goalProgram === "rekomposisi";
            const preview = programPreviews.rekomposisi;
            return (
              <button
                type="button"
                onClick={() => setGoalProgram("rekomposisi")}
                className={[
                  "w-full rounded-[26px] border p-4 text-left transition-all duration-200",
                  active
                    ? "border-[#B8A4FF] bg-[#1B1630] shadow-[0_12px_28px_rgba(184,164,255,0.18)]"
                    : "border-[#262040] bg-[#151224] hover:border-[#3A3160]",
                ].join(" ")}
              >
                <div className="flex items-start gap-3">
                  <div className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B8A4FF] to-[#7C63E6] text-[#FFC145] shadow-sm">
                    <Shield
                      className="h-4 w-4 fill-[#FFC145] text-[#FFF3C4]"
                      strokeWidth={2}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15.5px] font-extrabold text-white">
                        Rekomposisi
                      </span>
                      <span className="rounded-full bg-[#2A2444] px-2.5 py-0.5 text-[10.5px] font-bold text-[#DFDCF0]">
                        Maintenance
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#A39DC0]">
                      Kalori seimbang setara TDEE dengan fokus protein tinggi
                      (2.0g/kg) agar tubuh makin padat &amp; proporsional.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#0D0A18] px-3.5 py-2.5 font-mono text-[12.5px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
                    <Flame
                      className="h-4 w-4 text-[#B8A4FF]"
                      strokeWidth={2.1}
                    />
                    <span>
                      {preview.targetKcal.toLocaleString("id-ID")} kkal/hari
                    </span>
                  </span>
                  <span className="font-extrabold text-[#B8A4FF]">
                    Target {preview.targetProteinG}g Protein
                  </span>
                </div>
              </button>
            );
          })()}

          {/* 3. Bulking Bersih (+300 kkal) */}
          {(() => {
            const active = goalProgram === "bulking";
            const preview = programPreviews.bulking;
            return (
              <button
                type="button"
                onClick={() => setGoalProgram("bulking")}
                className={[
                  "w-full rounded-[26px] border p-4 text-left transition-all duration-200",
                  active
                    ? "border-[#FF85B3] bg-[#1B1630] shadow-[0_12px_28px_rgba(255,133,179,0.16)]"
                    : "border-[#262040] bg-[#151224] hover:border-[#3A3160]",
                ].join(" ")}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#6EE7B7]/15 text-[#6EE7B7] ring-1 ring-[#6EE7B7]/35">
                    <TrendingUp className="h-4 w-4" strokeWidth={2.3} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15.5px] font-extrabold text-white">
                        Bulking Bersih (+300 kkal)
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[#A39DC0]">
                      Surplus kalori terkontrol +300 kkal dengan karbohidrat
                      &amp; protein optimal untuk menaikkan massa otot.
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#0D0A18] px-3.5 py-2.5 font-mono text-[12.5px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
                    <Flame
                      className="h-4 w-4 text-[#FF85B3]"
                      strokeWidth={2.1}
                    />
                    <span>
                      {preview.targetKcal.toLocaleString("id-ID")} kkal/hari
                    </span>
                  </span>
                  <span className="font-extrabold text-[#FF85B3]">
                    Target {preview.targetProteinG}g Protein
                  </span>
                </div>
              </button>
            );
          })()}
        </div>
      </section>

      {/* ====================================================================
          STAGE 3: TOMBOL CTA PILL GRADIENT PINK -> WARM YELLOW (#111111 BOLD)
          ==================================================================== */}
      <button
        type="submit"
        disabled={saving}
        className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF85B3] to-[#FFC145] px-6 text-[15px] font-extrabold tracking-[-0.01em] text-[#111111] shadow-[0_14px_32px_rgba(255,133,179,0.28)] transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
      >
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-[#111111]" strokeWidth={2.4} />
            <span>Menyimpan Profil...</span>
          </>
        ) : savedToast ? (
          <>
            <Check className="h-4 w-4 text-[#111111]" strokeWidth={2.6} />
            <span>Profil &amp; Target Diterapkan!</span>
          </>
        ) : (
          <span>{submitLabel}</span>
        )}
      </button>
    </form>
  );
}
