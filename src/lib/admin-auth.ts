export const ADMIN_SESSION_STORAGE_KEY = "takar_admin_portal_session_v1";
export const ADMIN_PROFILE_STORAGE_KEY = "takar_admin_profile_v1";
export const ADMIN_USERS_STORAGE_KEY = "takar_admin_managed_users_v1";

export interface AdminProfileState {
  name: string;
  email: string;
  roleTitle: string;
  avatarUrl: string | null;
  avatarPreset: string | null;
  customPassword?: string | null;
}

export const DEFAULT_ADMIN_PROFILE: AdminProfileState = {
  name: "TAKAR Super Admin",
  email: "admin@takar.id",
  roleTitle: "Head of Nutrition Catalog",
  avatarUrl: null,
  avatarPreset: "pastel:yellow",
  customPassword: null,
};
