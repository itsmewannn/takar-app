"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, MessageSquare, User, Utensils } from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Beranda",
    icon: Home,
    match: (p: string) => p === "/" || p.startsWith("/dashboard"),
  },
  {
    href: "/makan",
    label: "Makan",
    icon: Utensils,
    match: (p: string) => p.startsWith("/makan") || p.startsWith("/scan"),
  },
  {
    href: "/taka-ai",
    label: "TAKA AI",
    icon: MessageSquare,
    match: (p: string) => p.startsWith("/taka-ai"),
  },
  {
    href: "/profil",
    label: "Profil",
    icon: User,
    match: (p: string) =>
      p.startsWith("/profil") ||
      p.startsWith("/profile") ||
      p.startsWith("/settings"),
  },
] as const;

/**
 * Quiet-chrome bottom navigation (4px grid, nested radius 16px / 10px,
 * single Lucide icon size 18px stroke 1.5, ease-out 180ms without bounce).
 */
export function FloatingBottomNav() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();

  const activeIndex = React.useMemo(() => {
    const idx = NAV_ITEMS.findIndex((it) => it.match(pathname));
    return idx >= 0 ? idx : 0;
  }, [pathname]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const item of NAV_ITEMS) {
        router.prefetch(item.href);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [router]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[430px] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <nav
        aria-label="Navigasi utama TAKAR"
        className="pointer-events-auto grid grid-cols-4 gap-1 rounded-[16px] border border-hairline bg-surface/95 p-1.5 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
      >
        {NAV_ITEMS.map((item, index) => {
          const isActive = index === activeIndex;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              aria-current={isActive ? "page" : undefined}
              className={[
                "relative flex h-11 flex-col items-center justify-center gap-0.5 rounded-[10px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] active:scale-[0.98]",
                isActive
                  ? "bg-subtle text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  : "text-[var(--color-ink-muted)] hover:bg-subtle/60 hover:text-ink-secondary",
              ].join(" ")}
            >
              <Icon
                className="h-[18px] w-[18px]"
                strokeWidth={1.5}
                style={
                  isActive ? { color: "var(--color-accent)" } : undefined
                }
              />
              <span
                className={[
                  "text-[11px] leading-none",
                  isActive ? "font-medium text-ink" : "font-normal",
                ].join(" ")}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
