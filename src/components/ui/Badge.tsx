import * as React from "react";

export interface BadgeProps {
  variant?: "calibrated" | "neutral" | "warning" | "dark";
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<BadgeProps["variant"]>, string> = {
  calibrated: "bg-bento-mint font-extrabold text-[#111111]",
  neutral: "bg-subtle font-semibold text-ink-secondary",
  warning: "bg-bento-yellow font-extrabold text-[#111111]",
  dark: "bg-[#111111]/85 font-semibold text-white backdrop-blur-sm",
};

export function Badge({
  variant = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] leading-tight",
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}
