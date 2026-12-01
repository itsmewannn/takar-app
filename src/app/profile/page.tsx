"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BentoInlineLoader } from "@/components/SplashScreen";
import type { BodyScannerSaveInput } from "@/components/profile/BodyScannerCard";
import type { UserProfileRow, UserTargetRow } from "@/types/database.types";

const BodyScannerCard = dynamic(
  () =>
    import("@/components/profile/BodyScannerCard").then(
      (m) => m.BodyScannerCard
    ),
  {
    loading: () => <BentoInlineLoader message="Menyiapkan 3D Bio-Scanner..." />,
  }
);

export default function ProfilePage() {
  const router = useRouter();
  const { user, getAuthHeaders, updateUserProfileLive } = useAuth();
  const [profile, setProfile] = React.useState<UserProfileRow | undefined>(
    undefined
  );

  const userId = user?.id ?? "";
  const profileCacheKey = userId ? `takar_profile_v2_${userId}` : "";
  const targetCacheKey = userId ? `takar_target_v2_${userId}` : "";
  const fetchedForUserRef = React.useRef<string>("");

  React.useEffect(() => {
    if (!userId || fetchedForUserRef.current === userId) return;
    fetchedForUserRef.current = userId;

    try {
      const cached = localStorage.getItem(profileCacheKey);
      if (cached) {
        setProfile(JSON.parse(cached) as UserProfileRow);
      }
    } catch {
      // Abaikan error storage
    }

    let active = true;
    fetch("/api/profile", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { profile?: UserProfileRow } | null) => {
        if (!active || !res?.profile) return;
        setProfile((prev) => {
          const merged: UserProfileRow = {
            ...res.profile!,
            username: res.profile!.username ?? prev?.username ?? null,
            bio: res.profile!.bio ?? prev?.bio ?? null,
            avatar_url: res.profile!.avatar_url ?? prev?.avatar_url ?? null,
            avatar_preset:
              res.profile!.avatar_preset ?? prev?.avatar_preset ?? null,
          };
          try {
            localStorage.setItem(profileCacheKey, JSON.stringify(merged));
          } catch {
            // Abaikan error storage
          }
          return merged;
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [userId, profileCacheKey, getAuthHeaders]);

  const handleSaveBodyProfile = async (input: BodyScannerSaveInput) => {
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({
        ...input,
        display_name: profile?.display_name ?? user?.name ?? null,
        username: profile?.username ?? user?.username ?? null,
        bio: profile?.bio ?? user?.bio ?? null,
        avatar_url: profile?.avatar_url ?? user?.avatarUrl ?? null,
        avatar_preset: profile?.avatar_preset ?? user?.avatarPreset ?? null,
      }),
    });

    if (!res.ok) return;

    const data = (await res.json()) as {
      profile: UserProfileRow;
      target: Omit<UserTargetRow, "id">;
    };

    const mergedProfile: UserProfileRow = {
      ...data.profile,
      username:
        data.profile.username ?? profile?.username ?? user?.username ?? null,
      bio: data.profile.bio ?? profile?.bio ?? user?.bio ?? null,
      avatar_url:
        data.profile.avatar_url ??
        profile?.avatar_url ??
        user?.avatarUrl ??
        null,
      avatar_preset:
        data.profile.avatar_preset ??
        profile?.avatar_preset ??
        user?.avatarPreset ??
        null,
    };

    setProfile(mergedProfile);

    if (userId) {
      try {
        localStorage.setItem(profileCacheKey, JSON.stringify(mergedProfile));
        localStorage.setItem(
          targetCacheKey,
          JSON.stringify({
            id: userId,
            user_id: userId,
            ...data.target,
          })
        );
      } catch {
        // Abaikan error storage
      }
    }

    updateUserProfileLive({});

    setTimeout(() => {
      router.push("/profil");
    }, 550);
  };

  if (!user) {
    return <BentoInlineLoader message="Memuat 3D Bio-Scanner..." />;
  }

  return (
    <div className="dark flex min-h-dvh flex-col bg-[#0E0B1A] pb-32 text-white">
      <header className="flex items-center gap-3.5 px-5 pb-3 pt-[max(1.3rem,calc(env(safe-area-inset-top)+0.55rem))]">
        <Link
          href="/profil"
          prefetch={true}
          aria-label="Kembali ke profil"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#2B2445] bg-[#19152B] text-white transition-transform hover:scale-105 active:scale-95"
        >
          <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={2} />
        </Link>
        <div>
          <h1 className="text-[20px] font-extrabold tracking-[-0.025em] text-white">
            Profil Tubuh &amp; Scanner
          </h1>
          <p className="text-[12px] font-medium text-[#9D96BA]">
            Kalibrasi BMI, TDEE, dan target program makanmu
          </p>
        </div>
      </header>

      <main className="px-5 pt-2">
        <BodyScannerCard
          initialProfile={profile}
          onSave={handleSaveBodyProfile}
        />
      </main>
    </div>
  );
}
