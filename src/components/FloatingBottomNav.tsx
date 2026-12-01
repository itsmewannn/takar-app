"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home } from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Home",
    isHomeIcon: true,
    match: (p: string) => p === "/" || p.startsWith("/dashboard"),
  },
  {
    href: "/makan",
    label: "Makan",
    isHomeIcon: false,
    match: (p: string) => p.startsWith("/makan") || p.startsWith("/scan"),
  },
  {
    href: "/taka-ai",
    label: "TAKA AI",
    isHomeIcon: false,
    match: (p: string) => p.startsWith("/taka-ai"),
  },
  {
    href: "/profil",
    label: "Profil",
    isHomeIcon: false,
    match: (p: string) =>
      p.startsWith("/profil") ||
      p.startsWith("/profile") ||
      p.startsWith("/settings"),
  },
] as const;

/**
 * Floating Pill Bottom Navigation dengan indikator aktif Frosted Liquid Glass
 * (layoutId="activeNavGlass") yang meluncur mulus (spring physics) mengikuti tab aktif,
 * disertai route prefetching otomatis agar perpindahan menu instan tanpa lag.
 */
export function FloatingBottomNav() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const forceWhiteBar = pathname.startsWith("/profile");

  const navRef = React.useRef<HTMLElement | null>(null);
  const itemRefs = React.useRef<Array<HTMLAnchorElement | null>>([]);
  const [indicator, setIndicator] = React.useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 10, width: 48, ready: false });

  const activeIndex = React.useMemo(() => {
    const idx = NAV_ITEMS.findIndex((it) => it.match(pathname));
    return idx >= 0 ? idx : 0;
  }, [pathname]);

  // Prefetch seluruh rute utama di waktu idle agar klik menu pertama langsung instan
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const item of NAV_ITEMS) {
        router.prefetch(item.href);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [router]);

  const measureActiveTab = React.useCallback(() => {
    const activeEl = itemRefs.current[activeIndex];
    if (!activeEl) return;
    setIndicator({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeIndex]);

  React.useLayoutEffect(() => {
    measureActiveTab();
  }, [measureActiveTab, pathname]);

  React.useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureActiveTab());
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [measureActiveTab]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[430px] px-5 pb-[max(1.05rem,env(safe-area-inset-bottom))]">
      <nav
        ref={navRef}
        aria-label="Navigasi utama User App TAKAR"
        className={[
          "pointer-events-auto relative flex h-[66px] w-full items-center justify-between rounded-full border px-2.5 backdrop-blur-xl transition-colors duration-200",
          forceWhiteBar
            ? "border-white/55 bg-white/92 text-[#111111] shadow-[0_18px_44px_rgba(0,0,0,0.62)]"
            : "border-white/12 bg-[#111111]/92 text-white shadow-[0_18px_42px_rgba(0,0,0,0.24)] dark:border-white/55 dark:bg-white/92 dark:text-[#111111] dark:shadow-[0_18px_44px_rgba(0,0,0,0.68)]",
        ].join(" ")}
      >
        {/* Sliding Frosted Glass Pill Indicator (layoutId="activeNavGlass") */}
        <span
          aria-hidden="true"
          data-layout-id="activeNavGlass"
          style={{
            transform: `translate3d(${indicator.left}px, -50%, 0)`,
            width: `${indicator.width}px`,
            opacity: indicator.ready ? 1 : 0,
            transition:
              "transform 380ms cubic-bezier(0.34, 1.38, 0.64, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease",
          }}
          className={[
            "pointer-events-none absolute left-0 top-1/2 z-0 h-11 rounded-full backdrop-blur-md",
            forceWhiteBar
              ? "border border-black/15 bg-[#111111] shadow-[0_6px_18px_rgba(17,17,17,0.28),inset_0_1px_1px_rgba(255,255,255,0.22)]"
              : "border border-white/75 bg-white/95 shadow-[0_6px_20px_rgba(255,255,255,0.22),inset_0_1px_2px_rgba(255,255,255,0.95)] dark:border-black/15 dark:bg-[#111111] dark:shadow-[0_6px_18px_rgba(17,17,17,0.28),inset_0_1px_1px_rgba(255,255,255,0.22)]",
          ].join(" ")}
        />

        {NAV_ITEMS.map((item, index) => {
          const isActive = index === activeIndex;

          return (
            <Link
              key={item.href}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              href={item.href}
              prefetch={true}
              aria-label={item.isHomeIcon && isActive ? "Home" : undefined}
              aria-current={isActive ? "page" : undefined}
              className={[
                "relative z-10 flex h-11 items-center justify-center rounded-full text-[12.5px] transition-colors duration-200 active:scale-95",
                item.isHomeIcon && isActive ? "w-12 px-0" : "px-4",
                isActive
                  ? forceWhiteBar
                    ? "font-extrabold text-white"
                    : "font-extrabold text-[#111111] dark:text-white"
                  : forceWhiteBar
                    ? "font-semibold text-[#111111]/65 hover:text-[#111111]"
                    : "font-semibold text-white/72 hover:text-white dark:text-[#111111]/65 dark:hover:text-[#111111]",
              ].join(" ")}
            >
              {item.isHomeIcon && isActive ? (
                <Home className="h-[19px] w-[19px]" strokeWidth={2.3} />
              ) : (
                item.label
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
