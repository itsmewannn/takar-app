"use client";

import * as React from "react";

/**
 * Ilustrasi 3D Bunga/Asterisk Kuning Hangat pada sisi kanan Hero Card Lavender (#B8A4FF)
 */
export function BentoSunburstFlowerSvg({ className = "" }: { className?: string }) {
  const uid = React.useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      aria-hidden="true"
      className={`select-none ${className}`}
    >
      <defs>
        <radialGradient
          id={`${uid}-petal`}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(62 54) rotate(48) scale(96)"
        >
          <stop offset="0%" stopColor="#FFF3B0" />
          <stop offset="45%" stopColor="#FFC145" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
        <radialGradient
          id={`${uid}-center`}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(76 74) scale(28)"
        >
          <stop offset="0%" stopColor="#FFE58F" />
          <stop offset="100%" stopColor="#EA8C00" />
        </radialGradient>
      </defs>

      {/* Bayangan halus 3D di atas kartu lavender */}
      <g opacity="0.16" transform="translate(5, 8)">
        {[0, 60, 120].map((deg) => (
          <rect
            key={deg}
            x="62"
            y="10"
            width="36"
            height="140"
            rx="18"
            transform={`rotate(${deg} 80 80)`}
            fill="#2E1065"
          />
        ))}
      </g>

      {/* 6 Kelopak Geometris 3D */}
      {[0, 60, 120].map((deg) => (
        <rect
          key={deg}
          x="62"
          y="10"
          width="36"
          height="140"
          rx="18"
          transform={`rotate(${deg} 80 80)`}
          fill={`url(#${uid}-petal)`}
        />
      ))}

      {/* Pusat lembut + Highlight cahaya */}
      <circle cx="80" cy="80" r="22" fill={`url(#${uid}-center)`} opacity="0.65" />
      <ellipse
        cx="72"
        cy="34"
        rx="7"
        ry="14"
        fill="#FFFFFF"
        fillOpacity="0.45"
      />
    </svg>
  );
}

/**
 * Ilustrasi 3D Lonceng Lavender dengan Badge Pink pada Kartu Kuning Tinggi (#FFC145)
 */
export function BentoBellSculptureSvg({
  badgeCount = 1,
  className = "",
}: {
  badgeCount?: number;
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`select-none ${className}`}
    >
      <defs>
        <radialGradient
          id={`${uid}-bell`}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(46 42) rotate(52) scale(68)"
        >
          <stop offset="0%" stopColor="#F3E8FF" />
          <stop offset="50%" stopColor="#B8A4FF" />
          <stop offset="100%" stopColor="#7C5CFA" />
        </radialGradient>
        <radialGradient id={`${uid}-clapper`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#DDD6FE" />
          <stop offset="100%" stopColor="#5B3FD6" />
        </radialGradient>
      </defs>

      <g transform="rotate(-14 60 64)">
        {/* Bayangan lembut di atas kartu kuning */}
        <ellipse
          cx="62"
          cy="99"
          rx="32"
          ry="8"
          fill="#92400E"
          fillOpacity="0.18"
        />

        {/* Bola bandul bawah */}
        <circle cx="60" cy="92" r="11" fill={`url(#${uid}-clapper)`} />

        {/* Pegangan cincin atas */}
        <circle
          cx="60"
          cy="24"
          r="8"
          stroke="#7C5CFA"
          strokeWidth="5"
          fill="#EDE9FE"
        />

        {/* Kubah lonceng 3D glossy */}
        <path
          d="M34 58 C34 39 45 28 60 28 C75 28 86 39 86 58 L95 80 C97 85 93 90 88 90 H32 C27 90 23 85 25 80 L34 58 Z"
          fill={`url(#${uid}-bell)`}
        />

        {/* Kilau 3D putih di sisi kiri lonceng */}
        <path
          d="M44 42 C41 50 39 62 36 74"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </g>

      {/* Badge notifikasi bulat Pink (#FF85B3) */}
      <g transform="translate(74, 20)">
        <circle cx="14" cy="14" r="13" fill="#FF6B9E" />
        <circle
          cx="14"
          cy="14"
          r="13"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="1.5"
        />
        <text
          x="14"
          y="18"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11"
          fontWeight="800"
          fontFamily="JetBrains Mono, monospace"
        >
          {Math.min(99, Math.max(1, badgeCount))}
        </text>
      </g>
    </svg>
  );
}

/**
 * Ilustrasi 3D Pita Gelombang Halus pada Kartu Sky Blue (#93C5FD)
 */
export function BentoRibbonSwirlSvg({ className = "" }: { className?: string }) {
  const uid = React.useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 110 90"
      fill="none"
      aria-hidden="true"
      className={`select-none ${className}`}
    >
      <defs>
        <linearGradient
          id={`${uid}-ribbon`}
          x1="12"
          y1="14"
          x2="96"
          y2="82"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#DBEAFE" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      <path
        d="M98 14 C72 16 68 42 84 48 C98 54 64 78 36 68 C18 62 24 84 8 84"
        stroke="#1E40AF"
        strokeOpacity="0.12"
        strokeWidth="14"
        strokeLinecap="round"
        transform="translate(2, 4)"
      />
      <path
        d="M98 14 C72 16 68 42 84 48 C98 54 64 78 36 68 C18 62 24 84 8 84"
        stroke={`url(#${uid}-ribbon)`}
        strokeWidth="13"
        strokeLinecap="round"
      />
    </svg>
  );
}
