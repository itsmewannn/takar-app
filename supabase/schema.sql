-- ============================================================================
-- TAKAR — Supabase PostgreSQL Production Schema & Strict Role-Based RLS
-- Project ID: lbihxxbhtzcmkfrabzsm (https://lbihxxbhtzcmkfrabzsm.supabase.co)
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated;

-- ============================================================================
-- 1. TABEL PROFIL PENGGUNA: public.profiles (1:1 dengan auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  display_name TEXT,
  username TEXT,
  bio TEXT,
  avatar_url TEXT,
  avatar_preset TEXT DEFAULT 'pastel:lavender',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  gender TEXT NOT NULL DEFAULT 'pria' CHECK (gender IN ('pria', 'wanita')),
  age INTEGER NOT NULL DEFAULT 25 CHECK (age BETWEEN 12 AND 100),
  weight_kg NUMERIC(5, 1) NOT NULL DEFAULT 68.0 CHECK (weight_kg BETWEEN 30 AND 250),
  height_cm NUMERIC(5, 1) NOT NULL DEFAULT 170.0 CHECK (height_cm BETWEEN 120 AND 230),
  activity_level TEXT NOT NULL DEFAULT 'moderate' CHECK (
    activity_level IN ('sedentary', 'light', 'moderate', 'active')
  ),
  goal_program TEXT NOT NULL DEFAULT 'rekomposisi' CHECK (
    goal_program IN ('cutting', 'bulking', 'rekomposisi')
  ),
  bmi NUMERIC(4, 1) NOT NULL DEFAULT 23.5,
  tdee_kcal INTEGER NOT NULL DEFAULT 2200,
  target_kcal INTEGER NOT NULL DEFAULT 2200 CHECK (target_kcal > 0),
  target_protein_g INTEGER NOT NULL DEFAULT 135 CHECK (target_protein_g > 0),
  target_carbs_g INTEGER NOT NULL DEFAULT 220 CHECK (target_carbs_g >= 0),
  target_fat_g INTEGER NOT NULL DEFAULT 60 CHECK (target_fat_g >= 0),
  hydration_goal_ml INTEGER NOT NULL DEFAULT 2500 CHECK (hydration_goal_ml > 0),
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_logged_date DATE,
  streak_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_celebrated_month INTEGER NOT NULL DEFAULT 0 CHECK (last_celebrated_month >= 0),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
CREATE INDEX IF NOT EXISTS idx_profiles_username ON public.profiles (username);

-- ============================================================================
-- 2. TABEL KATALOG MAKANAN TKPI: public.food_catalog
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.food_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT[] NOT NULL DEFAULT '{}',
  category TEXT NOT NULL CHECK (
    category IN (
      'karbo',
      'protein_hewani',
      'protein_nabati',
      'sayur',
      'sambal_pelengkap'
    )
  ),
  kcal_per_100g NUMERIC(6, 1) NOT NULL CHECK (kcal_per_100g >= 0),
  protein_per_100g NUMERIC(6, 1) NOT NULL CHECK (protein_per_100g >= 0),
  carbs_per_100g NUMERIC(6, 1) NOT NULL CHECK (carbs_per_100g >= 0),
  fat_per_100g NUMERIC(6, 1) NOT NULL CHECK (fat_per_100g >= 0),
  default_unit_type TEXT NOT NULL CHECK (
    default_unit_type IN ('centong', 'potong', 'sdm', 'butir', 'mangkuk')
  ),
  grams_per_unit NUMERIC(6, 1) NOT NULL CHECK (grams_per_unit > 0),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_food_catalog_category ON public.food_catalog (category);
CREATE INDEX IF NOT EXISTS idx_food_catalog_aliases ON public.food_catalog USING GIN (aliases);
CREATE INDEX IF NOT EXISTS idx_food_catalog_created_by ON public.food_catalog (created_by);

-- ============================================================================
-- 3. TABEL LOG MAKANAN HARIAN: public.food_logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.food_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  meal_type TEXT NOT NULL DEFAULT 'makan_siang' CHECK (
    meal_type IN ('sarapan', 'makan_siang', 'makan_malam', 'camilan')
  ),
  image_url TEXT,
  total_kcal INTEGER NOT NULL DEFAULT 0 CHECK (total_kcal >= 0),
  total_protein_g NUMERIC(6, 1) NOT NULL DEFAULT 0 CHECK (total_protein_g >= 0),
  total_carbs_g NUMERIC(6, 1) NOT NULL DEFAULT 0 CHECK (total_carbs_g >= 0),
  total_fat_g NUMERIC(6, 1) NOT NULL DEFAULT 0 CHECK (total_fat_g >= 0),
  hidden_kcal INTEGER NOT NULL DEFAULT 0 CHECK (hidden_kcal >= 0),
  reference_calibrated BOOLEAN NOT NULL DEFAULT FALSE,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_food_logs_user_logged_at
  ON public.food_logs (user_id, logged_at DESC);

-- ============================================================================
-- 4. TABEL LOG HIDRASI HARIAN: public.hydration_logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.hydration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount_ml INTEGER NOT NULL DEFAULT 0 CHECK (amount_ml >= 0 AND amount_ml <= 15000),
  goal_ml INTEGER NOT NULL DEFAULT 2500 CHECK (goal_ml >= 500 AND goal_ml <= 15000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_hydration_logs_user_date UNIQUE (user_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_hydration_logs_user_date
  ON public.hydration_logs (user_id, log_date DESC);

-- ============================================================================
-- 5. FUNGSI KEAMANAN ROLE & TRIGGER OTOMATIS on_auth_user_created
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.enforce_profile_role_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'authenticated'
     AND current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'anon' THEN
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_admin() THEN
      NEW.role := 'user';
    END IF;
    NEW.created_at := COALESCE(NEW.created_at, NOW());
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Forbidden: kolom id profil tidak dapat diubah.';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Forbidden: hanya admin yang diizinkan mengubah role pengguna.';
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_profile_role_security ON public.profiles;
CREATE TRIGGER trg_enforce_profile_role_security
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_role_security();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_username TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'Sobat Takar'), '@', 1)
  );
  v_username := NULLIF(TRIM(NEW.raw_user_meta_data->>'username'), '');

  INSERT INTO public.profiles (
    id, email, full_name, display_name, username, role
  )
  VALUES (
    NEW.id, NEW.email, v_full_name, v_full_name, v_username, 'user'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
    display_name = COALESCE(public.profiles.display_name, EXCLUDED.display_name);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_profile_role_security() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_my_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) & TABLE GRANTS
-- ============================================================================
GRANT SELECT ON public.food_catalog TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.food_catalog TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hydration_logs TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hydration_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: user hanya baca/ubah datanya sendiri tanpa ubah role; admin penuh
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR public.is_admin());

CREATE POLICY "profiles_insert_own_or_admin"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (((SELECT auth.uid()) = id AND role = 'user') OR public.is_admin());

CREATE POLICY "profiles_update_own_no_role_change_or_admin"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id OR public.is_admin())
  WITH CHECK (((SELECT auth.uid()) = id AND role = public.get_my_role()) OR public.is_admin());

CREATE POLICY "profiles_delete_admin_only"
  ON public.profiles FOR DELETE TO authenticated
  USING (public.is_admin());

-- Food Catalog: publik baca, HANYA admin CRUD
CREATE POLICY "food_catalog_select_all"
  ON public.food_catalog FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "food_catalog_insert_admin_only"
  ON public.food_catalog FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "food_catalog_update_admin_only"
  ON public.food_catalog FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "food_catalog_delete_admin_only"
  ON public.food_catalog FOR DELETE TO authenticated
  USING (public.is_admin());

-- Food Logs: isolasi ketat per user_id
CREATE POLICY "food_logs_select_own_or_admin"
  ON public.food_logs FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin());

CREATE POLICY "food_logs_insert_own_or_admin"
  ON public.food_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_admin());

CREATE POLICY "food_logs_update_own_or_admin"
  ON public.food_logs FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_admin());

CREATE POLICY "food_logs_delete_own_or_admin"
  ON public.food_logs FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin());

-- Hydration Logs: isolasi ketat per user_id
CREATE POLICY "hydration_logs_select_own_or_admin"
  ON public.hydration_logs FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin());

CREATE POLICY "hydration_logs_insert_own_or_admin"
  ON public.hydration_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_admin());

CREATE POLICY "hydration_logs_update_own_or_admin"
  ON public.hydration_logs FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_admin());

CREATE POLICY "hydration_logs_delete_own_or_admin"
  ON public.hydration_logs FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin());
