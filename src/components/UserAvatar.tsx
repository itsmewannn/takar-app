"use client";

import * as React from "react";

export type AvatarPresetKey =
  | "pastel:lavender"
  | "pastel:pink"
  | "pastel:yellow"
  | "pastel:blue"
  | "pastel:mint"
  | "3d:bio-female"
  | "3d:bio-male"
  | "3d:robot-ai"
  | "3d:fitness"
  | "3d:food-bowl";

export const AVATAR_PASTEL_PRESETS: Array<{
  key: AvatarPresetKey;
  label: string;
  bgHex: string;
}> = [
  { key: "pastel:lavender", label: "Lavender", bgHex: "#B8A4FF" },
  { key: "pastel:pink", label: "Soft Pink", bgHex: "#FF85B3" },
  { key: "pastel:yellow", label: "Warm Yellow", bgHex: "#FFC145" },
  { key: "pastel:blue", label: "Sky Blue", bgHex: "#93C5FD" },
  { key: "pastel:mint", label: "Mint", bgHex: "#6EE7B7" },
];

export const AVATAR_3D_PRESETS: Array<{
  key: AvatarPresetKey;
  label: string;
  src: string;
  bgHex: string;
}> = [
  {
    key: "3d:bio-female",
    label: "3D Wanita",
    src: "/assets/3d/bio-female.png",
    bgHex: "#EFE9FF",
  },
  {
    key: "3d:bio-male",
    label: "3D Pria",
    src: "/assets/3d/bio-male.png",
    bgHex: "#E8F1FF",
  },
  {
    key: "3d:robot-ai",
    label: "TAKA Robot",
    src: "/assets/3d/robot-ai.png",
    bgHex: "#FFE4EF",
  },
  {
    key: "3d:fitness",
    label: "3D Fitness",
    src: "/assets/3d/fitness.png",
    bgHex: "#EFE9FF",
  },
  {
    key: "3d:food-bowl",
    label: "3D Bowl",
    src: "/assets/3d/food-bowl.png",
    bgHex: "#FFF3CC",
  },
];

export function getInitialsFromName(name?: string | null): string {
  const safe = (name ?? "").trim();
  if (!safe) return "TK";
  const parts = safe.split(/\s+/).filter(Boolean);
  const first = parts[0];
  const second = parts[1];
  if (!first) return "TK";
  if (!second) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

/**
 * Kompres file gambar avatar di sisi klien ke 160x160 JPEG ringan (~8-14KB)
 * agar penyimpanan ke Supabase & localStorage instan tanpa membebani memori.
 */
export async function compressAvatarFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung."));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia."));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.fillStyle = "#EFE9FF";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  avatarPreset?: string | null;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export function UserAvatar({
  name,
  avatarUrl,
  avatarPreset,
  sizeClass = "h-11 w-11",
  textClass = "text-[14px]",
  className = "",
}: UserAvatarProps) {
  const cleanUrl = avatarUrl?.trim() || "";

  if (cleanUrl) {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-white/50 dark:ring-white/15 ${sizeClass} ${className}`}
      >
        <img
          src={cleanUrl}
          alt={name ? `Avatar ${name}` : "Avatar Pengguna"}
          decoding="async"
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  const preset3d = AVATAR_3D_PRESETS.find((p) => p.key === avatarPreset);
  if (preset3d) {
    return (
      <span
        style={{ backgroundColor: preset3d.bgHex }}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full p-1 ${sizeClass} ${className}`}
      >
        <img
          src={preset3d.src}
          alt={name ? `Avatar ${name}` : preset3d.label}
          decoding="async"
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  const presetPastel = AVATAR_PASTEL_PRESETS.find((p) => p.key === avatarPreset);
  const bgHex = presetPastel?.bgHex ?? "#B8A4FF";

  return (
    <span
      style={{ backgroundColor: bgHex }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold tracking-tight text-[#111111] ${sizeClass} ${textClass} ${className}`}
    >
      {getInitialsFromName(name)}
    </span>
  );
}
