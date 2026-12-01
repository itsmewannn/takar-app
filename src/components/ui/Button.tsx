import * as React from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "charcoal" | "secondary" | "subtle" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  fullWidth = false,
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary:
      "bg-gradient-to-r from-[#FF85B3] to-[#FFC145] text-[#111111] font-extrabold shadow-[0_10px_24px_rgba(255,133,179,0.24)] hover:brightness-105 active:scale-[0.99]",
    charcoal:
      "bg-[#111111] text-white font-bold shadow-soft hover:bg-[#23232F] active:scale-[0.99] dark:bg-[#232038]",
    secondary:
      "bg-surface text-ink font-bold shadow-soft ring-1 ring-hairline hover:bg-subtle active:scale-[0.99]",
    subtle:
      "bg-subtle text-ink font-bold hover:opacity-90 active:scale-[0.99]",
    ghost:
      "bg-transparent text-ink-secondary font-semibold hover:bg-subtle hover:text-ink",
  };

  const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "h-9 px-4 text-[13px] rounded-full gap-1.5",
    md: "h-12 px-5 text-[14px] rounded-full gap-2",
    lg: "h-[52px] px-6 text-[15px] rounded-full gap-2",
  };

  return (
    <button
      type={props.type ?? "button"}
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bento-lavender/50 disabled:cursor-not-allowed disabled:opacity-55",
        variantClasses[variant],
        sizeClasses[size],
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.2} />
      ) : null}
      {children}
    </button>
  );
}
