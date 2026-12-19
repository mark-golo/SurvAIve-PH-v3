-- Migration: Camp Manager tables in Supabase
-- Run this in the Supabase SQL Editor once.
-- Moves camp_managers, evacuee_registrations, victim_extended_profiles from XAMPP-only to Supabase.

-- ── 1. camp_managers ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.camp_managers (
  id             UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  contact_number TEXT,
  gmail          TEXT,
  province       TEXT,
  municipality   TEXT,
  center_ids     JSONB NOT NULL DEFAULT '[]',
  status         TEXT  NOT NULL DEFAULT 'active',
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.camp_managers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cm_self_read"   ON public.camp_managers;
DROP POLICY IF EXISTS "cm_self_update" ON public.camp_managers;
DROP POLICY IF EXISTS "cm_admin_all"   ON public.camp_managers;

CREATE POLICY "cm_self_read"   ON public.camp_managers FOR SELECT USING (auth.uid() = id);
CREATE POLICY "cm_self_update" ON public.camp_managers FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "cm_admin_all"   ON public.camp_managers FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin','superadmin'))
);

-- ── 2. evacuee_registrations ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.evacuee_registrations (
  id                   BIGSERIAL PRIMARY KEY,
  center_id            BIGINT REFERENCES public.evacuation_centers(id),
  camp_manager_id      UUID REFERENCES auth.users(id),
  full_name            TEXT,
  age                  INTEGER,
  sex                  TEXT,
  contact_number       TEXT,
  alt_contact          TEXT,
  municipality         TEXT,
  barangay             TEXT,
  address              TEXT,
  evacuation_method    TEXT,
  household_head_name  TEXT,
  household_size       INTEGER DEFAULT 1,
  dependents_info      JSONB DEFAULT '[]',
  missing_members      JSONB DEFAULT '[]',
  medical_conditions   TEXT,
  allergies            TEXT,
  medications          TEXT,
  mobility_needs       TEXT,
  is_pregnant          BOOLEAN DEFAULT FALSE,
  has_infants          BOOLEAN DEFAULT FALSE,
  is_older_adult       BOOLEAN DEFAULT FALSE,
  injury_notes         TEXT,
  needs_food           BOOLEAN DEFAULT FALSE,
  needs_water          BOOLEAN DEFAULT FALSE,
  needs_bedding        BOOLEAN DEFAULT FALSE,
  needs_clothing       BOOLEAN DEFAULT FALSE,
  needs_hygiene        BOOLEAN DEFAULT FALSE,
  needs_medical        BOOLEAN DEFAULT FALSE,
  needs_psychosocial   BOOLEAN DEFAULT FALSE,
  needs_other          BOOLEAN DEFAULT FALSE,
  has_pets             BOOLEAN DEFAULT FALSE,
  shelter_area         TEXT,
  record_status        TEXT DEFAULT 'registered',
  departure_at         TIMESTAMPTZ,
  departure_type       TEXT,
  transfer_destination TEXT,
  match_status         TEXT DEFAULT 'unmatched',
  victim_account_id    UUID,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.evacuee_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "er_admin_all"     ON public.evacuee_registrations;
DROP POLICY IF EXISTS "er_camp_manager"  ON public.evacuee_registrations;

CREATE POLICY "er_admin_all" ON public.evacuee_registrations FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin','superadmin'))
);
-- Camp manager: access registrations only for their assigned centers
CREATE POLICY "er_camp_manager" ON public.evacuee_registrations FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.camp_managers cm
    WHERE cm.id = auth.uid()
      AND cm.center_ids @> to_jsonb(center_id)
  )
);

-- ── 3. victim_extended_profiles ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.victim_extended_profiles (
  id               UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  medical_history  TEXT,
  current_meds     TEXT,
  allergies        TEXT,
  mental_health    TEXT,
  special_needs    TEXT,
  case_notes       TEXT,
  care_status      TEXT DEFAULT 'monitoring',
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.victim_extended_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vep_admin_all" ON public.victim_extended_profiles;
DROP POLICY IF EXISTS "vep_cm_read"   ON public.victim_extended_profiles;

CREATE POLICY "vep_admin_all" ON public.victim_extended_profiles FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin','superadmin'))
);
CREATE POLICY "vep_cm_read" ON public.victim_extended_profiles FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'camp_manager')
);

-- ── 4. Evacuee summary RPC ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_evacuee_summary(p_center_id BIGINT)
RETURNS JSON LANGUAGE sql SECURITY DEFINER AS $$
  SELECT json_build_object(
    'total_registered',   COUNT(*) FILTER (WHERE departure_at IS NULL),
    'arrivals_today',     COUNT(*) FILTER (WHERE DATE(created_at AT TIME ZONE 'Asia/Manila') = CURRENT_DATE),
    'departures_today',   COUNT(*) FILTER (WHERE departure_at IS NOT NULL AND DATE(departure_at AT TIME ZONE 'Asia/Manila') = CURRENT_DATE),
    'needs_food',         COUNT(*) FILTER (WHERE needs_food        = TRUE AND departure_at IS NULL),
    'needs_water',        COUNT(*) FILTER (WHERE needs_water       = TRUE AND departure_at IS NULL),
    'needs_bedding',      COUNT(*) FILTER (WHERE needs_bedding     = TRUE AND departure_at IS NULL),
    'needs_clothing',     COUNT(*) FILTER (WHERE needs_clothing    = TRUE AND departure_at IS NULL),
    'needs_hygiene',      COUNT(*) FILTER (WHERE needs_hygiene     = TRUE AND departure_at IS NULL),
    'needs_medical',      COUNT(*) FILTER (WHERE needs_medical     = TRUE AND departure_at IS NULL),
    'needs_psychosocial', COUNT(*) FILTER (WHERE needs_psychosocial = TRUE AND departure_at IS NULL),
    'needs_other',        COUNT(*) FILTER (WHERE needs_other       = TRUE AND departure_at IS NULL)
  )
  FROM public.evacuee_registrations
  WHERE center_id = p_center_id
$$;

-- ── 5. evacuation_center_resources RLS: allow camp_manager for their centers ────
DROP POLICY IF EXISTS "ecr_camp_manager" ON public.evacuation_center_resources;

CREATE POLICY "ecr_camp_manager" ON public.evacuation_center_resources FOR ALL USING (
  EXISTS (
    SELECT 1 FROM public.camp_managers cm
    WHERE cm.id = auth.uid()
      AND cm.center_ids @> to_jsonb(center_id)
  )
);
