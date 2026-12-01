"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { FloatingBottomNav } from "@/components/FloatingBottomNav";
import { SplashScreen } from "@/components/SplashScreen";

function AuthenticatedUserViewport({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const { status } = useAuth();

  const hideBottomNav =
    status !== "authenticated" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/scan");

  return (
    <>
      <div key={pathname} className="animate-glass-page flex flex-1 flex-col">
        {children}
      </div>
      {!hideBottomNav && <FloatingBottomNav />}
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin") ?? false;

  if (isAdminRoute) {
    return (
      <div className="min-h-dvh w-full bg-[#0B0B0F] text-white antialiased">
        {children}
      </div>
    );
  }

  return (
    <>
      <SplashScreen />
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-x-hidden border-x border-frame/60 bg-canvas shadow-[0_0_54px_rgb(0,0,0,0.08)] transition-colors duration-200">
        <AuthProvider>
          <AuthenticatedUserViewport>{children}</AuthenticatedUserViewport>
        </AuthProvider>
      </div>
    </>
  );
}
