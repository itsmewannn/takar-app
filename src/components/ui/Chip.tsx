import * as React from "react";

export interface ChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  mono?: boolean;
}

export function Chip({
  active = false,
  mono = false,
  className = "",
  children,
  ...props
}: ChipProps) {
  return (
    <button
      type={props.type ?? "button"}
      aria-pressed={active}
      className={[
        "inline-flex h-9 items-center justify-center rounded-full px-3.5 text-[12px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bento-lavender/45",
        active
          ? "bg-bento-lavender font-extrabold text-[#111111] shadow-[0_4px_12px_rgba(184,164,255,0.3)]"
          : "bg-subtle font-semibold text-ink-secondary hover:text-ink",
        mono ? "font-mono tabular-nums" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
