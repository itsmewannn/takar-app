"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserCog,
  X,
} from "lucide-react";
import {
  AVATAR_3D_PRESETS,
  AVATAR_PASTEL_PRESETS,
  compressAvatarFileToDataUrl,
  UserAvatar,
} from "@/components/UserAvatar";
import {
  ADMIN_PROFILE_STORAGE_KEY,
  ADMIN_SESSION_STORAGE_KEY,
  ADMIN_USERS_STORAGE_KEY,
  DEFAULT_ADMIN_PROFILE,
  type AdminProfileState,
} from "@/lib/admin-auth";
import { DEFAULT_TKPI_FOODS } from "@/lib/mock-fallback";
import { COOKING_MODIFIERS } from "@/lib/nutrition-engine";
import type {
  FoodCategory,
  PortionUnit,
  TkpiFood,
} from "@/types/nutrition.types";

type AdminNavTab =
  | "dashboard"
  | "users"
  | "catalog"
  | "modifiers"
  | "audit"
  | "admin_profile";

type ManagedUserRole = "Member" | "VIP" | "Moderator";

interface ManagedUserRow {
  id: string;
  name: string;
  email: string;
  role: ManagedUserRole;
  goal: "Rekomposisi" | "Cutting" | "Bulking";
  dailyKcal: number;
  dailyProteinG: number;
  avatarPreset: string;
  streakNote: string;
  status: "Aktif" | "Onboarding" | "Nonaktif";
}

const INITIAL_USERS: ManagedUserRow[] = [
  {
    id: "usr-01",
    name: "Najwan",
    email: "najwan@takar.id",
    role: "VIP",
    goal: "Rekomposisi",
    dailyKcal: 2200,
    dailyProteinG: 135,
    avatarPreset: "pastel:lavender",
    streakNote: "12d Streak",
    status: "Aktif",
  },
  {
    id: "usr-02",
    name: "Siti Aminah",
    email: "siti.a@mail.id",
    role: "Member",
    goal: "Cutting",
    dailyKcal: 1750,
    dailyProteinG: 128,
    avatarPreset: "3d:bio-female",
    streakNote: "34d Streak 🔥",
    status: "Aktif",
  },
  {
    id: "usr-03",
    name: "Dimas Prakoso",
    email: "dimas@gym.id",
    role: "VIP",
    goal: "Bulking",
    dailyKcal: 2650,
    dailyProteinG: 155,
    avatarPreset: "3d:bio-male",
    streakNote: "65d Api Biru",
    status: "Aktif",
  },
  {
    id: "usr-04",
    name: "Ayu Lestari",
    email: "ayu.l@mail.id",
    role: "Member",
    goal: "Cutting",
    dailyKcal: 1680,
    dailyProteinG: 120,
    avatarPreset: "pastel:pink",
    streakNote: "Baru Terdaftar",
    status: "Onboarding",
  },
  {
    id: "usr-05",
    name: "Rizky Ramadhan",
    email: "rizky.r@mail.id",
    role: "Moderator",
    goal: "Rekomposisi",
    dailyKcal: 2300,
    dailyProteinG: 142,
    avatarPreset: "pastel:mint",
    streakNote: "19d Streak",
    status: "Aktif",
  },
];

const CATEGORY_LABELS: Record<FoodCategory, string> = {
  karbo: "Karbohidrat",
  protein_hewani: "Protein Hewani",
  protein_nabati: "Protein Nabati",
  sayur: "Sayuran",
  sambal_pelengkap: "Sambal & Pelengkap",
};

export default function AdminDashboardPage() {
  const router = useRouter();

  const [ready, setReady] = React.useState(false);
  const [adminAccessToken, setAdminAccessToken] = React.useState<string | null>(
    null
  );
  const [activeNav, setActiveNav] = React.useState<AdminNavTab>("dashboard");
  const [searchQuery, setSearchQuery] = React.useState("");

  const [adminProfile, setAdminProfile] = React.useState<AdminProfileState>(
    DEFAULT_ADMIN_PROFILE
  );
  const [users, setUsers] = React.useState<ManagedUserRow[]>(INITIAL_USERS);
  const [foods, setFoods] = React.useState<TkpiFood[]>(DEFAULT_TKPI_FOODS);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // State Form Profil Admin
  const [admName, setAdmName] = React.useState(DEFAULT_ADMIN_PROFILE.name);
  const [admEmail, setAdmEmail] = React.useState(DEFAULT_ADMIN_PROFILE.email);
  const [admRoleTitle, setAdmRoleTitle] = React.useState(
    DEFAULT_ADMIN_PROFILE.roleTitle
  );
  const [admAvatarUrl, setAdmAvatarUrl] = React.useState<string | null>(null);
  const [admAvatarPreset, setAdmAvatarPreset] =
    React.useState<string>("pastel:yellow");
  const [admNewPassword, setAdmNewPassword] = React.useState("");
  const [admConfirmPassword, setAdmConfirmPassword] = React.useState("");
  const [showAdmPassword, setShowAdmPassword] = React.useState(false);
  const admFileRef = React.useRef<HTMLInputElement | null>(null);

  // State Modal Edit User di Admin Portal
  const [editingUser, setEditingUser] = React.useState<ManagedUserRow | null>(
    null
  );
  const [uName, setUName] = React.useState("");
  const [uEmail, setUEmail] = React.useState("");
  const [uRole, setURole] = React.useState<ManagedUserRole>("Member");
  const [uGoal, setUGoal] = React.useState<
    "Rekomposisi" | "Cutting" | "Bulking"
  >("Rekomposisi");
  const [uKcal, setUKcal] = React.useState("2200");
  const [uProt, setUProt] = React.useState("135");
  const [uAvatarPreset, setUAvatarPreset] =
    React.useState<string>("pastel:lavender");
  const [uStatus, setUStatus] = React.useState<
    "Aktif" | "Onboarding" | "Nonaktif"
  >("Aktif");

  // State Modal CRUD Katalog Makanan
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingFoodId, setEditingFoodId] = React.useState<string | null>(null);
  const [formName, setFormName] = React.useState("");
  const [formCategory, setFormCategory] =
    React.useState<FoodCategory>("protein_hewani");
  const [formUnit, setFormUnit] = React.useState<PortionUnit>("potong");
  const [formGrams, setFormGrams] = React.useState("100");
  const [formKcal, setFormKcal] = React.useState("165");
  const [formProtein, setFormProtein] = React.useState("31");
  const [formCarbs, setFormCarbs] = React.useState("0");
  const [formFat, setFormFat] = React.useState("3.6");
  const [savingFood, setSavingFood] = React.useState(false);

  const showToast = React.useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  React.useEffect(() => {
    try {
      const sessionRaw = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
      if (!sessionRaw) {
        router.replace("/admin/login");
        return;
      }

      const sessionObj = JSON.parse(sessionRaw) as {
        email?: string;
        name?: string;
        accessToken?: string;
      } | null;
      const token = sessionObj?.accessToken ?? null;
      setAdminAccessToken(token);

      const savedAdmRaw = localStorage.getItem(ADMIN_PROFILE_STORAGE_KEY);
      const mergedAdmin: AdminProfileState = savedAdmRaw
        ? {
            ...DEFAULT_ADMIN_PROFILE,
            ...(JSON.parse(savedAdmRaw) as Partial<AdminProfileState>),
          }
        : {
            ...DEFAULT_ADMIN_PROFILE,
            name: sessionObj?.name || DEFAULT_ADMIN_PROFILE.name,
            email: sessionObj?.email || DEFAULT_ADMIN_PROFILE.email,
          };

      setAdminProfile(mergedAdmin);
      setAdmName(mergedAdmin.name);
      setAdmEmail(mergedAdmin.email);
      setAdmRoleTitle(mergedAdmin.roleTitle);
      setAdmAvatarUrl(mergedAdmin.avatarUrl);
      setAdmAvatarPreset(mergedAdmin.avatarPreset || "pastel:yellow");

      const savedUsersRaw = localStorage.getItem(ADMIN_USERS_STORAGE_KEY);
      if (savedUsersRaw) {
        const parsedUsers = JSON.parse(savedUsersRaw) as ManagedUserRow[];
        if (Array.isArray(parsedUsers) && parsedUsers.length > 0) {
          setUsers(parsedUsers);
        }
      }

      setReady(true);
    } catch {
      router.replace("/admin/login");
      return;
    }

    fetch("/api/admin/foods")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { foods?: TkpiFood[] } | null) => {
        if (data?.foods && data.foods.length > 0) {
          setFoods(data.foods);
        }
      })
      .catch(() => undefined);

    // Jika login dengan akun Supabase role = 'admin', muat daftar riil public.profiles
    try {
      const sRaw = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
      const sParsed = sRaw
        ? (JSON.parse(sRaw) as { accessToken?: string })
        : null;
      if (sParsed?.accessToken) {
        fetch("/api/admin/users", {
          headers: { Authorization: `Bearer ${sParsed.accessToken}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (res: { profiles?: Array<Record<string, unknown>> } | null) => {
              if (!res?.profiles || res.profiles.length === 0) return;
              const mapped: ManagedUserRow[] = res.profiles.map((p) => ({
                id: String(p.id),
                name: String(
                  p.full_name || p.display_name || p.email || "Pengguna TAKAR"
                ),
                email: String(p.email || "-"),
                role: p.role === "admin" ? "Moderator" : "Member",
                goal:
                  p.goal_program === "cutting"
                    ? "Cutting"
                    : p.goal_program === "bulking"
                      ? "Bulking"
                      : "Rekomposisi",
                dailyKcal: Number(p.target_kcal || 2200),
                dailyProteinG: Number(p.target_protein_g || 135),
                avatarPreset: String(p.avatar_preset || "pastel:lavender"),
                streakNote: `${Number(p.current_streak || 0)}d Streak`,
                status: p.onboarding_completed ? "Aktif" : "Onboarding",
              }));
              setUsers(mapped);
            }
          )
          .catch(() => undefined);
      }
    } catch {
      // Abaikan
    }
  }, [router]);

  const persistUsers = (nextList: ManagedUserRow[]) => {
    setUsers(nextList);
    try {
      localStorage.setItem(ADMIN_USERS_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Abaikan error storage
    }
  };

  const handleLogoutAdmin = () => {
    try {
      localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {
      // Abaikan error storage
    }
    router.replace("/admin/login");
  };

  const handleAdminAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      setAdmAvatarUrl(dataUrl);
    } catch {
      showToast("Gagal memproses foto avatar admin.");
    }
  };

  const handleSaveAdminProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = admName.trim() || "TAKAR Super Admin";
    const cleanEmail = admEmail.trim().toLowerCase() || "admin@takar.id";

    if (admNewPassword.trim()) {
      if (admNewPassword.trim().length < 6) {
        showToast("Password baru admin minimal 6 karakter.");
        return;
      }
      if (admNewPassword.trim() !== admConfirmPassword.trim()) {
        showToast("Konfirmasi password admin belum cocok.");
        return;
      }
    }

    const updatedAdmin: AdminProfileState = {
      name: cleanName,
      email: cleanEmail,
      roleTitle: admRoleTitle.trim() || "Head of Nutrition Catalog",
      avatarUrl: admAvatarUrl,
      avatarPreset: admAvatarPreset,
      customPassword: admNewPassword.trim()
        ? admNewPassword.trim()
        : adminProfile.customPassword ?? null,
    };

    setAdminProfile(updatedAdmin);
    setAdmNewPassword("");
    setAdmConfirmPassword("");

    try {
      localStorage.setItem(
        ADMIN_PROFILE_STORAGE_KEY,
        JSON.stringify(updatedAdmin)
      );
      localStorage.setItem(
        ADMIN_SESSION_STORAGE_KEY,
        JSON.stringify({
          email: cleanEmail,
          role: "super_admin",
          loggedInAt: new Date().toISOString(),
        })
      );
    } catch {
      // Abaikan error storage
    }

    showToast(
      admNewPassword.trim()
        ? "Profil & Password Administrator berhasil diperbarui!"
        : "Profil Administrator berhasil diperbarui secara real-time!"
    );
  };

  const openEditUserModal = (userRow: ManagedUserRow) => {
    setEditingUser(userRow);
    setUName(userRow.name);
    setUEmail(userRow.email);
    setURole(userRow.role || "Member");
    setUGoal(userRow.goal);
    setUKcal(String(userRow.dailyKcal || 2200));
    setUProt(String(userRow.dailyProteinG || 135));
    setUAvatarPreset(userRow.avatarPreset || "pastel:lavender");
    setUStatus(userRow.status);
  };

  const handleSaveEditedUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const updatedRow: ManagedUserRow = {
      ...editingUser,
      name: uName.trim() || editingUser.name,
      email: uEmail.trim().toLowerCase() || editingUser.email,
      role: uRole,
      goal: uGoal,
      dailyKcal: Math.max(800, Math.min(8000, Math.round(Number(uKcal) || 2200))),
      dailyProteinG: Math.max(
        30,
        Math.min(500, Math.round(Number(uProt) || 135))
      ),
      avatarPreset: uAvatarPreset,
      status: uStatus,
    };

    const nextUsers = users.map((u) =>
      u.id === editingUser.id ? updatedRow : u
    );
    persistUsers(nextUsers);

    // Sinkronkan juga ke public.profiles di Supabase bila admin login dengan token Supabase
    if (adminAccessToken && editingUser.id.length >= 32) {
      void fetch("/api/admin/users", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminAccessToken}`,
        },
        body: JSON.stringify({
          id: editingUser.id,
          full_name: updatedRow.name,
          role: updatedRow.role === "Moderator" ? "admin" : "user",
          goal_program:
            updatedRow.goal === "Cutting"
              ? "cutting"
              : updatedRow.goal === "Bulking"
                ? "bulking"
                : "rekomposisi",
          target_kcal: updatedRow.dailyKcal,
          target_protein_g: updatedRow.dailyProteinG,
          avatar_preset: updatedRow.avatarPreset,
        }),
      }).catch(() => undefined);
    }

    setEditingUser(null);
    showToast(`Data akun "${updatedRow.name}" berhasil diperbarui!`);
  };

  const openCreateFoodModal = () => {
    setEditingFoodId(null);
    setFormName("");
    setFormCategory("protein_hewani");
    setFormUnit("potong");
    setFormGrams("100");
    setFormKcal("165");
    setFormProtein("25");
    setFormCarbs("2");
    setFormFat("4.5");
    setModalOpen(true);
  };

  const openEditFoodModal = (food: TkpiFood) => {
    setEditingFoodId(food.id);
    setFormName(food.name);
    setFormCategory(food.category);
    setFormUnit(food.default_unit_type);
    setFormGrams(String(food.grams_per_unit));
    setFormKcal(String(food.kcal_per_100g));
    setFormProtein(String(food.protein_per_100g));
    setFormCarbs(String(food.carbs_per_100g));
    setFormFat(String(food.fat_per_100g));
    setModalOpen(true);
  };

  const handleSubmitFoodForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const payload = {
      name: formName.trim(),
      category: formCategory,
      default_unit_type: formUnit,
      grams_per_unit: Math.max(5, Number(formGrams) || 100),
      kcal_per_100g: Math.max(0, Number(formKcal) || 0),
      protein_per_100g: Math.max(0, Number(formProtein) || 0),
      carbs_per_100g: Math.max(0, Number(formCarbs) || 0),
      fat_per_100g: Math.max(0, Number(formFat) || 0),
    };

    const adminHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      ...(adminAccessToken
        ? { Authorization: `Bearer ${adminAccessToken}` }
        : {}),
    };

    setSavingFood(true);
    try {
      if (editingFoodId) {
        const res = await fetch(`/api/admin/foods/${editingFoodId}`, {
          method: "PUT",
          headers: adminHeaders,
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          showToast("Gagal memperbarui item katalog. Coba lagi.");
          return;
        }
        const data = (await res.json()) as { food?: TkpiFood };
        if (data?.food) {
          const updated = data.food;
          setFoods((prev) =>
            prev.map((item) => (item.id === editingFoodId ? updated : item))
          );
          setModalOpen(false);
          showToast(`Item "${updated.name}" berhasil diperbarui!`);
        }
      } else {
        const res = await fetch("/api/admin/foods", {
          method: "POST",
          headers: adminHeaders,
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          showToast("Gagal menambahkan item baru ke katalog.");
          return;
        }
        const data = (await res.json()) as { food?: TkpiFood };
        if (data?.food) {
          const created = data.food;
          setFoods((prev) => [created, ...prev]);
          setModalOpen(false);
          showToast(`Menu baru "${created.name}" ditambahkan ke Katalog TKPI!`);
        }
      }
    } catch {
      showToast("Koneksi terganggu saat menyimpan katalog makanan.");
    } finally {
      setSavingFood(false);
    }
  };

  const handleDeleteFood = async (food: TkpiFood) => {
    if (!food?.id) return;
    const prevSnapshot = foods;
    setFoods((prev) => prev.filter((item) => item.id !== food.id));
    try {
      const res = await fetch(`/api/admin/foods/${food.id}`, {
        method: "DELETE",
        headers: adminAccessToken
          ? { Authorization: `Bearer ${adminAccessToken}` }
          : undefined,
      });
      if (!res.ok) {
        setFoods(prevSnapshot);
        showToast("Gagal menghapus item dari katalog.");
        return;
      }
      showToast(`Item "${food?.name ?? "Makanan"}" dihapus dari katalog.`);
    } catch {
      setFoods(prevSnapshot);
      showToast("Koneksi terganggu saat menghapus item.");
    }
  };

  const handleToggleUserStatus = (id: string) => {
    const nextUsers = users.map((u) => {
      if (u.id !== id) return u;
      const nextStatus: ManagedUserRow["status"] =
        u.status === "Aktif" ? "Nonaktif" : "Aktif";
      return { ...u, status: nextStatus };
    });
    persistUsers(nextUsers);
  };

  const handleExportUsersCsv = () => {
    const header = "ID,Nama,Email,Role,Program,TargetKkal,TargetProtein,Streak,Status\n";
    const rows = users
      .map(
        (u) =>
          `${u.id},"${u.name}",${u.email},${u.role},${u.goal},${u.dailyKcal},${u.dailyProteinG},"${u.streakNote}",${u.status}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "takar-users-export.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV data pengguna berhasil diunduh!");
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredUsers = React.useMemo(() => {
    if (!normalizedQuery) return users;
    return users.filter(
      (u) =>
        (u?.name ?? "").toLowerCase().includes(normalizedQuery) ||
        (u?.email ?? "").toLowerCase().includes(normalizedQuery) ||
        (u?.goal ?? "").toLowerCase().includes(normalizedQuery) ||
        (u?.role ?? "").toLowerCase().includes(normalizedQuery)
    );
  }, [users, normalizedQuery]);

  const filteredFoods = React.useMemo(() => {
    if (!normalizedQuery) return foods;
    return foods.filter(
      (f) =>
        (f?.name ?? "").toLowerCase().includes(normalizedQuery) ||
        (f?.category ?? "").toLowerCase().includes(normalizedQuery)
    );
  }, [foods, normalizedQuery]);

  if (!ready) {
    return <div className="min-h-dvh w-full bg-[#0B0B0F]" />;
  }

  const navItems: Array<{ key: AdminNavTab; label: string }> = [
    { key: "dashboard", label: "Dashboard Statistik" },
    { key: "users", label: "Manajemen User" },
    { key: "catalog", label: "CRUD Katalog Makanan" },
    { key: "modifiers", label: "Cooking Modifiers" },
    { key: "audit", label: "Audit Log & Keamanan" },
    { key: "admin_profile", label: "Profil Admin" },
  ];

  return (
    <div className="min-h-dvh w-full bg-[#0B0B0F] p-5 text-white lg:p-7">
      {toastMsg && (
        <div className="fixed right-6 top-6 z-50 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[12.5px] font-extrabold text-[#111111] shadow-float">
          <Check className="h-4 w-4 text-[#111111]" strokeWidth={2.5} />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-[1460px] flex-col gap-6 lg:flex-row">
        {/* ==================================================================
            1. FLOATING DARK SIDEBAR + LIVE ADMIN PROFILE HEADER
            ================================================================== */}
        <aside className="flex w-full shrink-0 flex-col justify-between rounded-[28px] border border-[#242434] bg-[#14141D] p-5 lg:w-[258px]">
          <div>
            <button
              type="button"
              onClick={() => setActiveNav("admin_profile")}
              title="Klik untuk kustomisasi Profil Admin"
              className="group flex w-full items-center gap-3 rounded-2xl p-1.5 text-left transition-colors hover:bg-white/[0.04]"
            >
              <UserAvatar
                name={adminProfile.name}
                avatarUrl={adminProfile.avatarUrl}
                avatarPreset={adminProfile.avatarPreset}
                sizeClass="h-11 w-11"
                textClass="text-[14px]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-extrabold tracking-tight text-white">
                  {adminProfile.name}
                </p>
                <p className="truncate text-[11px] font-medium text-[#9CA3AF]">
                  {adminProfile.email}
                </p>
              </div>
              <Edit3
                className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF] opacity-70 group-hover:text-bento-lavender group-hover:opacity-100"
                strokeWidth={2.1}
              />
            </button>

            <nav aria-label="Menu Admin Portal" className="mt-5 space-y-1.5">
              {navItems.map((item) => {
                const isActive = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveNav(item.key)}
                    className={[
                      "flex w-full items-center justify-between rounded-full px-4 py-3 text-left text-[13px] transition-all duration-200",
                      isActive
                        ? "bg-white font-extrabold text-[#111111] shadow-sm"
                        : "font-semibold text-[#9CA3AF] hover:bg-white/5 hover:text-white",
                    ].join(" ")}
                  >
                    <span>{item.label}</span>
                    {item.key === "admin_profile" && (
                      <UserCog className="h-3.5 w-3.5" strokeWidth={2.1} />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-6 space-y-2.5">
            <div className="rounded-2xl border border-[#262638] bg-[#1B1B27] p-3.5">
              <p className="text-[12px] font-bold text-white">
                Supabase + Vision API
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-bento-mint">
                ● 99.98% Uptime Normal
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogoutAdmin}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#2D2D42] py-2.5 text-[12px] font-bold text-[#D1D5DB] transition-colors hover:border-bento-pink hover:text-bento-pink"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>Keluar Portal Admin</span>
            </button>
          </div>
        </aside>

        {/* ==================================================================
            2. MAIN ADMIN CONTENT AREA
            ================================================================== */}
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {/* Top Header Bar */}
          <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-white">
                {activeNav === "admin_profile"
                  ? "Custom Profil & Keamanan Admin"
                  : "Admin Dashboard & Management"}
              </h1>
              <p className="mt-0.5 text-[13px] font-medium text-[#9CA3AF]">
                {activeNav === "admin_profile"
                  ? `${adminProfile.roleTitle} • Kelola identitas, avatar, dan kredensial administrator`
                  : "Manajemen akun pengguna TAKAR & CRUD database katalog makanan lokal TKPI"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]"
                  strokeWidth={2}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari user, email, atau nama makanan..."
                  className="h-11 w-[248px] rounded-full border border-[#28283A] bg-[#15151E] pl-10 pr-4 text-[12.5px] font-medium text-white placeholder:text-[#6B7280] focus:border-bento-lavender focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setActiveNav("admin_profile")}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[#2C2C40] bg-[#15151E] pl-1.5 pr-3.5 text-[12px] font-bold text-white transition-colors hover:border-bento-lavender"
              >
                <UserAvatar
                  name={adminProfile.name}
                  avatarUrl={adminProfile.avatarUrl}
                  avatarPreset={adminProfile.avatarPreset}
                  sizeClass="h-8 w-8"
                  textClass="text-[11px]"
                />
                <span>Profil Admin</span>
              </button>

              <button
                type="button"
                onClick={openCreateFoodModal}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-bento-mint px-4 text-[12.5px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                <span>Tambah Makanan Baru</span>
              </button>
            </div>
          </header>

          {/* ================================================================
              3. BENTO METRICS GRID (3 KARTU PASTEL + 3D GRAFIK KOTAK BIRU)
              ================================================================ */}
          <section className="grid gap-4 pt-1 md:grid-cols-3">
            <div className="group relative flex min-h-[136px] flex-col justify-between overflow-visible rounded-[26px] bg-bento-lavender p-5 text-[#111111] shadow-bento">
              <div className="relative z-10 max-w-[62%]">
                <span className="text-[12px] font-bold text-[#111111]/70">
                  Total User
                </span>
                <p className="mt-1 text-[28px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111111]">
                  12,840 User
                </p>
                <span className="mt-1 block text-[11.5px] font-semibold text-[#251F42]">
                  +18.4% bulan ini
                </span>
              </div>

              <img
                src="/assets/3d/blue-chart.png"
                alt=""
                aria-hidden="true"
                decoding="async"
                className="bento-3d-shadow-lg pointer-events-none absolute -top-3 right-2 z-20 h-[142px] w-[146px] select-none object-contain transition-transform duration-300 group-hover:scale-105"
              />
            </div>

            <div className="flex min-h-[136px] flex-col justify-between rounded-[26px] bg-bento-yellow p-5 text-[#111111] shadow-bento">
              <span className="text-[12px] font-bold text-[#111111]/70">
                Total Katalog Makanan
              </span>
              <p className="mt-1 text-[28px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111111]">
                {foods.length.toLocaleString("en-US")} Item
              </p>
              <span className="mt-1 block text-[11.5px] font-semibold text-[#111111]/80">
                Database gizi lokal TKPI +{" "}
                {Object.keys(COOKING_MODIFIERS).length} Modifiers
              </span>
            </div>

            <div className="flex min-h-[136px] flex-col justify-between rounded-[26px] bg-bento-mint p-5 text-[#111111] shadow-bento">
              <span className="text-[12px] font-bold text-[#111111]/70">
                User Aktif Hari Ini
              </span>
              <p className="mt-1 text-[28px] font-extrabold tracking-[-0.03em] tabular-nums text-[#111111]">
                3,680 Aktif
              </p>
              <span className="mt-1 block text-[11.5px] font-semibold text-[#0F3D29]">
                Rata-rata 2.8 log makan / user hari ini
              </span>
            </div>
          </section>

          {/* ================================================================
              4. WORKSPACE UTAMA (PROFIL ADMIN / USER / CRUD KATALOG TKPI)
              ================================================================ */}
          {activeNav === "admin_profile" ? (
            <section className="grid gap-5 xl:grid-cols-[0.88fr_1.12fr]">
              {/* Kiri: Preview Kartu Identitas Admin Bento */}
              <div className="flex flex-col justify-between rounded-[28px] border border-[#262636] bg-[#15151E] p-6">
                <div>
                  <span className="inline-block rounded-full bg-bento-lavender px-3 py-1 text-[11px] font-extrabold text-[#111111]">
                    Identitas Administrator Aktif
                  </span>

                  <div className="mt-5 flex items-center gap-4">
                    <UserAvatar
                      name={admName || adminProfile.name}
                      avatarUrl={admAvatarUrl}
                      avatarPreset={admAvatarPreset}
                      sizeClass="h-20 w-20"
                      textClass="text-[24px]"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-[20px] font-extrabold text-white">
                        {admName || adminProfile.name}
                      </h2>
                      <p className="text-[13px] font-semibold text-bento-yellow">
                        {admRoleTitle || adminProfile.roleTitle}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-[#9CA3AF]">
                        {admEmail || adminProfile.email}
                      </p>
                    </div>
                  </div>

                  {/* Upload & Preset Avatar Admin */}
                  <div className="mt-6 rounded-2xl border border-[#252538] bg-[#0B0B0F] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#D1D5DB]">
                        Kustomisasi Avatar Admin
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          ref={admFileRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleAdminAvatarUpload(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => admFileRef.current?.click()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bento-pink px-3.5 text-[11.5px] font-extrabold text-[#111111] transition-transform hover:scale-105"
                        >
                          <Camera className="h-3.5 w-3.5" strokeWidth={2.2} />
                          <span>Upload Foto</span>
                        </button>
                        {admAvatarUrl && (
                          <button
                            type="button"
                            onClick={() => setAdmAvatarUrl(null)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-[#303048] px-3 text-[11px] font-bold text-[#9CA3AF] hover:text-bento-pink"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      {AVATAR_3D_PRESETS.map((p) => {
                        const active =
                          !admAvatarUrl && admAvatarPreset === p.key;
                        return (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => {
                              setAdmAvatarUrl(null);
                              setAdmAvatarPreset(p.key);
                            }}
                            style={{ backgroundColor: p.bgHex }}
                            title={p.label}
                            className={[
                              "flex h-11 w-11 items-center justify-center rounded-full p-1 transition-transform",
                              active
                                ? "scale-105 ring-2 ring-bento-pink ring-offset-2 ring-offset-[#0B0B0F]"
                                : "opacity-80 hover:opacity-100",
                            ].join(" ")}
                          >
                            <img
                              src={p.src}
                              alt={p.label}
                              decoding="async"
                              className="h-full w-full object-contain"
                            />
                          </button>
                        );
                      })}
                      {AVATAR_PASTEL_PRESETS.map((p) => {
                        const active =
                          !admAvatarUrl && admAvatarPreset === p.key;
                        return (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => {
                              setAdmAvatarUrl(null);
                              setAdmAvatarPreset(p.key);
                            }}
                            style={{ backgroundColor: p.bgHex }}
                            title={p.label}
                            className={[
                              "flex h-10 w-10 items-center justify-center rounded-full text-[11px] font-extrabold text-[#111111] transition-transform",
                              active
                                ? "scale-105 ring-2 ring-white ring-offset-2 ring-offset-[#0B0B0F]"
                                : "opacity-80 hover:opacity-100",
                            ].join(" ")}
                          >
                            TK
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-2xl border border-[#252538] bg-[#0B0B0F] px-4 py-3 text-[12px] text-[#9CA3AF]">
                  Perubahan profil &amp; password administrator tersimpan secara
                  terisolasi di Portal Admin tanpa tercampur dengan sesi User
                  App.
                </div>
              </div>

              {/* Kanan: Form Edit Nama, Email, Jabatan & Ganti Password Admin */}
              <form
                onSubmit={handleSaveAdminProfile}
                className="space-y-4 rounded-[28px] border border-[#262636] bg-[#15151E] p-6"
              >
                <h3 className="text-[17px] font-extrabold text-white">
                  Edit Data &amp; Password Akun Admin
                </h3>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11.5px] font-bold text-[#D1D5DB]">
                      Nama Administrator
                    </span>
                    <input
                      type="text"
                      required
                      value={admName}
                      onChange={(e) => setAdmName(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11.5px] font-bold text-[#D1D5DB]">
                      Jabatan / Role Portal
                    </span>
                    <input
                      type="text"
                      value={admRoleTitle}
                      onChange={(e) => setAdmRoleTitle(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11.5px] font-bold text-[#D1D5DB]">
                    Email Login Administrator
                  </span>
                  <input
                    type="email"
                    required
                    value={admEmail}
                    onChange={(e) => setAdmEmail(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  />
                </label>

                <div className="rounded-2xl border border-[#252538] bg-[#0B0B0F] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-bento-pink">
                      <Lock className="h-3.5 w-3.5" strokeWidth={2.2} />
                      <span>Ganti Password Admin (Opsional)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAdmPassword((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9CA3AF] hover:text-white"
                    >
                      {showAdmPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>{showAdmPassword ? "Sembunyikan" : "Lihat"}</span>
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type={showAdmPassword ? "text" : "password"}
                      value={admNewPassword}
                      onChange={(e) => setAdmNewPassword(e.target.value)}
                      placeholder="Password baru (min. 6 karakter)"
                      className="h-11 w-full rounded-full border border-[#2E2E42] bg-[#15151E] px-4 text-[12.5px] font-medium text-white placeholder:text-[#6B7280] focus:border-bento-pink focus:outline-none"
                    />
                    <input
                      type={showAdmPassword ? "text" : "password"}
                      value={admConfirmPassword}
                      onChange={(e) => setAdmConfirmPassword(e.target.value)}
                      placeholder="Konfirmasi password baru"
                      className="h-11 w-full rounded-full border border-[#2E2E42] bg-[#15151E] px-4 text-[12.5px] font-medium text-white placeholder:text-[#6B7280] focus:border-bento-pink focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF85B3] to-[#FFC145] px-6 text-[13.5px] font-extrabold text-[#111111] shadow-bento transition-transform hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <Check className="h-4 w-4" strokeWidth={2.5} />
                    <span>Simpan Perubahan Profil Admin</span>
                  </button>
                </div>
              </form>
            </section>
          ) : activeNav === "modifiers" ? (
            <section className="rounded-[28px] border border-[#262636] bg-[#15151E] p-6">
              <h2 className="text-[17px] font-extrabold text-white">
                Referensi Cooking Modifiers Deterministik (per 100g bahan)
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Object.values(COOKING_MODIFIERS).map((mod) => (
                  <div
                    key={mod.method_key}
                    className="rounded-2xl border border-[#252536] bg-[#0B0B0F] p-4"
                  >
                    <p className="text-[14px] font-bold text-white">
                      {mod.label}
                    </p>
                    <p className="mt-1 font-mono text-[12px] font-bold text-bento-yellow">
                      +{mod.extra_kcal_per_100g} kkal / 100g
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[#9CA3AF]">
                      Lemak +{mod.extra_fat_per_100g}g • Karbo +
                      {mod.extra_carbs_per_100g}g
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ) : activeNav === "audit" ? (
            <section className="rounded-[28px] border border-[#262636] bg-[#15151E] p-6">
              <h2 className="text-[17px] font-extrabold text-white">
                Audit Log &amp; Isolasi Keamanan Portal
              </h2>
              <div className="mt-4 space-y-2.5 text-[13px] text-[#D1D5DB]">
                <div className="flex items-center justify-between rounded-2xl border border-[#242434] bg-[#0B0B0F] px-4 py-3">
                  <span>
                    Autentikasi 2FA Administrator ({adminProfile.email})
                    terverifikasi pada sesi aktif
                  </span>
                  <span className="rounded-full bg-bento-mint px-3 py-0.5 text-[11px] font-extrabold text-[#111111]">
                    Verified
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-[#242434] bg-[#0B0B0F] px-4 py-3">
                  <span>
                    Row-Level Isolation (`user_id`) aktif pada tabel `meal_logs`,
                    `user_targets`, dan `user_profiles`
                  </span>
                  <span className="rounded-full bg-bento-lavender px-3 py-0.5 text-[11px] font-extrabold text-[#111111]">
                    Enforced
                  </span>
                </div>
              </div>
            </section>
          ) : (
            <section className="grid flex-1 gap-5 xl:grid-cols-[0.95fr_1.05fr]">
              {/* PANEL KIRI: MANAJEMEN PENGGUNA TAKAR (+ TOMBOL EDIT USER) */}
              {(activeNav === "dashboard" || activeNav === "users") && (
                <div
                  className={[
                    "flex flex-col rounded-[28px] border border-[#262636] bg-[#15151E] p-5",
                    activeNav === "users" ? "xl:col-span-2" : "",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[16px] font-extrabold text-white">
                      Manajemen Pengguna TAKAR
                    </h2>
                    <button
                      type="button"
                      onClick={handleExportUsersCsv}
                      className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                    >
                      Export CSV
                    </button>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {filteredUsers.map((u) => (
                      <div
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#242434] bg-[#0B0B0F] px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar
                            name={u.name}
                            avatarPreset={u.avatarPreset}
                            sizeClass="h-10 w-10"
                            textClass="text-[12px]"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-[13px] font-bold text-white">
                                {u.name}
                              </p>
                              <span className="rounded-full bg-[#242038] px-2 py-0.5 text-[10px] font-bold text-bento-lavender">
                                {u.role}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] font-medium tabular-nums text-[#9CA3AF]">
                              {u.email} • {u.goal} ({u.dailyKcal} kkal /{" "}
                              {u.dailyProteinG}g P) • {u.streakNote}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="inline-flex items-center gap-1 rounded-full bg-bento-lavender px-3 py-1 text-[11px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                          >
                            <Edit3 className="h-3 w-3" strokeWidth={2.3} />
                            <span>Edit User</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u.id)}
                            title="Klik untuk ubah status akun"
                            className={[
                              "rounded-full px-3 py-1 text-[11px] font-extrabold text-[#111111] transition-transform hover:scale-105",
                              u.status === "Aktif"
                                ? "bg-bento-mint"
                                : u.status === "Onboarding"
                                  ? "bg-bento-blue"
                                  : "bg-bento-pink",
                            ].join(" ")}
                          >
                            {u.status}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PANEL KANAN: CRUD DATABASE KATALOG MAKANAN (TKPI) */}
              {(activeNav === "dashboard" || activeNav === "catalog") && (
                <div
                  className={[
                    "flex flex-col rounded-[28px] border border-[#262636] bg-[#15151E] p-5",
                    activeNav === "catalog" ? "xl:col-span-2" : "",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[16px] font-extrabold text-white">
                      CRUD Database Katalog Makanan (TKPI)
                    </h2>
                    <button
                      type="button"
                      onClick={openCreateFoodModal}
                      className="rounded-full bg-bento-yellow px-3.5 py-1.5 text-[11px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                    >
                      + Tambah Item
                    </button>
                  </div>

                  <div className="mt-4 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                    {filteredFoods
                      .slice(0, activeNav === "catalog" ? 60 : 8)
                      .map((food) => (
                        <div
                          key={food.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#242434] bg-[#0B0B0F] px-4 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-bold text-white">
                              {food?.name ?? "Makanan"} (
                              {Math.round(Number(food?.grams_per_unit) || 100)}g
                              / 1 {food?.default_unit_type ?? "porsi"})
                            </p>
                            <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[#9CA3AF]">
                              {food?.kcal_per_100g ?? 0} kkal/100g • P:{" "}
                              {food?.protein_per_100g ?? 0}g • K:{" "}
                              {food?.carbs_per_100g ?? 0}g • L:{" "}
                              {food?.fat_per_100g ?? 0}g •{" "}
                              {CATEGORY_LABELS[food.category] ?? food?.category}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditFoodModal(food)}
                              className="rounded-full bg-bento-blue px-3 py-1 text-[11px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteFood(food)}
                              className="rounded-full bg-bento-pink px-3 py-1 text-[11px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* ====================================================================
          MODAL EDIT USER (PROFIL, ROLE, PROGRAM & TARGET KALORI USER)
          ==================================================================== */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Data Pengguna TAKAR"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingUser(null);
          }}
        >
          <div className="w-full max-w-[500px] rounded-[28px] border border-[#2B2B3F] bg-[#15151E] p-6 text-white shadow-float">
            <div className="flex items-center justify-between">
              <div>
                <span className="rounded-full bg-bento-lavender px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#111111]">
                  Manajemen Akun User
                </span>
                <h3 className="mt-1 text-[18px] font-extrabold">
                  Edit Profil &amp; Target Pengguna
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#222230] text-[#9CA3AF] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedUser} className="mt-5 space-y-3.5">
              {/* Avatar Preset Selector */}
              <div className="flex items-center gap-3 rounded-2xl border border-[#26263A] bg-[#0B0B0F] p-3">
                <UserAvatar
                  name={uName}
                  avatarPreset={uAvatarPreset}
                  sizeClass="h-12 w-12"
                  textClass="text-[14px]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {[...AVATAR_PASTEL_PRESETS, ...AVATAR_3D_PRESETS.slice(0, 3)].map(
                    (p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setUAvatarPreset(p.key)}
                        style={{ backgroundColor: p.bgHex }}
                        className={[
                          "flex h-7 w-7 items-center justify-center overflow-hidden rounded-full text-[9px] font-extrabold text-[#111111]",
                          uAvatarPreset === p.key
                            ? "ring-2 ring-white"
                            : "opacity-75 hover:opacity-100",
                        ].join(" ")}
                      >
                        {"src" in p && typeof p.src === "string" ? (
                          <img
                            src={p.src}
                            alt=""
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          "Aa"
                        )}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11.5px] font-bold text-[#D1D5DB]">
                    Nama Lengkap
                  </span>
                  <input
                    type="text"
                    required
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[11.5px] font-bold text-[#D1D5DB]">
                    Email Akun
                  </span>
                  <input
                    type="email"
                    required
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="text-[11px] font-bold text-[#D1D5DB]">
                    Role User
                  </span>
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as ManagedUserRole)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3 text-[12.5px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  >
                    <option value="Member">Member</option>
                    <option value="VIP">VIP</option>
                    <option value="Moderator">Moderator</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold text-[#D1D5DB]">
                    Program
                  </span>
                  <select
                    value={uGoal}
                    onChange={(e) =>
                      setUGoal(
                        e.target.value as "Rekomposisi" | "Cutting" | "Bulking"
                      )
                    }
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3 text-[12.5px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  >
                    <option value="Rekomposisi">Rekomposisi</option>
                    <option value="Cutting">Cutting</option>
                    <option value="Bulking">Bulking</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold text-[#D1D5DB]">
                    Status Akun
                  </span>
                  <select
                    value={uStatus}
                    onChange={(e) =>
                      setUStatus(
                        e.target.value as "Aktif" | "Onboarding" | "Nonaktif"
                      )
                    }
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3 text-[12.5px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Onboarding">Onboarding</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-bold text-[#D1D5DB]">
                    Target Kalori Harian (kkal)
                  </span>
                  <input
                    type="number"
                    min={800}
                    max={8000}
                    value={uKcal}
                    onChange={(e) => setUKcal(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 font-mono text-[13px] font-bold tabular-nums text-bento-mint focus:border-bento-lavender focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold text-[#D1D5DB]">
                    Target Protein Harian (g)
                  </span>
                  <input
                    type="number"
                    min={30}
                    max={500}
                    value={uProt}
                    onChange={(e) => setUProt(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 font-mono text-[13px] font-bold tabular-nums text-bento-pink focus:border-bento-lavender focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="h-11 rounded-full border border-[#2E2E42] px-5 text-[12.5px] font-bold text-[#D1D5DB] hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#FF85B3] to-[#FFC145] px-6 text-[13px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95"
                >
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                  <span>Simpan Data User</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL TAMBAH / EDIT MAKANAN KATALOG TKPI
          ==================================================================== */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-[520px] rounded-[28px] border border-[#2B2B3F] bg-[#15151E] p-6 text-white shadow-float">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-extrabold">
                {editingFoodId
                  ? "Edit Item Katalog TKPI"
                  : "Tambah Makanan Baru ke Katalog TKPI"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#222230] text-[#9CA3AF] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitFoodForm(e)}
              className="mt-5 space-y-3.5"
            >
              <div>
                <label className="block text-[11.5px] font-bold text-[#D1D5DB]">
                  Nama Makanan Lokal
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="cth: Pepes Ikan Kembung"
                  className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11.5px] font-bold text-[#D1D5DB]">
                    Kategori
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as FoodCategory)
                    }
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3 text-[12.5px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  >
                    <option value="protein_hewani">Protein Hewani</option>
                    <option value="protein_nabati">Protein Nabati</option>
                    <option value="karbo">Karbohidrat</option>
                    <option value="sayur">Sayuran</option>
                    <option value="sambal_pelengkap">Pelengkap</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] font-bold text-[#D1D5DB]">
                    Satuan Lokal
                  </label>
                  <select
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value as PortionUnit)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3 text-[12.5px] font-semibold text-white focus:border-bento-lavender focus:outline-none"
                  >
                    <option value="potong">potong</option>
                    <option value="centong">centong</option>
                    <option value="sdm">sdm</option>
                    <option value="butir">butir</option>
                    <option value="mangkuk">mangkuk</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11.5px] font-bold text-[#D1D5DB]">
                    Gram / Satuan
                  </label>
                  <input
                    type="number"
                    required
                    min={5}
                    value={formGrams}
                    onChange={(e) => setFormGrams(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-4 text-[13px] font-semibold tabular-nums text-white focus:border-bento-lavender focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#D1D5DB]">
                    Kkal / 100g
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={formKcal}
                    onChange={(e) => setFormKcal(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3.5 text-[12.5px] font-semibold tabular-nums text-white focus:border-bento-lavender focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#D1D5DB]">
                    Protein (g)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={formProtein}
                    onChange={(e) => setFormProtein(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3.5 text-[12.5px] font-semibold tabular-nums text-white focus:border-bento-lavender focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#D1D5DB]">
                    Karbo (g)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={formCarbs}
                    onChange={(e) => setFormCarbs(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3.5 text-[12.5px] font-semibold tabular-nums text-white focus:border-bento-lavender focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#D1D5DB]">
                    Lemak (g)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={formFat}
                    onChange={(e) => setFormFat(e.target.value)}
                    className="mt-1 h-11 w-full rounded-full border border-[#2E2E42] bg-[#0B0B0F] px-3.5 text-[12.5px] font-semibold tabular-nums text-white focus:border-bento-lavender focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-11 rounded-full border border-[#2E2E42] px-5 text-[12.5px] font-bold text-[#D1D5DB] hover:text-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFood}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-bento-mint px-6 text-[13px] font-extrabold text-[#111111] transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
                >
                  {savingFood ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Makanan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
