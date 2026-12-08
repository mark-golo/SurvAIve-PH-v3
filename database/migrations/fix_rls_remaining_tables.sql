-- ══════════════════════════════════════════════════════════════════
-- FIX 1 (Critical): victims — remove anonymous read of all PII
-- ══════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS "anon read victims" ON public.victims;

-- Victims can only read their own record (by device-bound contact number)
CREATE POLICY "victims_read_own"
  ON public.victims
  FOR SELECT
  TO anon, authenticated
  USING (
    contact_number = (
      (auth.jwt() -> 'app_metadata'::text) ->> 'contact_number'::text
    )
  );

-- ══════════════════════════════════════════════════════════════════
-- FIX 2 (Critical): evacuation_center_checkins — restrict UPDATE
-- ══════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS "update_checkins" ON public.evacuation_center_checkins;

CREATE POLICY "staff_update_checkins"
  ON public.evacuation_center_checkins
  FOR UPDATE
  TO authenticated
  USING (
    ((auth.jwt() -> 'app_metadata'::text) ->> 'role'::text)
    = ANY (ARRAY['admin'::text, 'superadmin'::text, 'response_agency'::text])
  );

-- ══════════════════════════════════════════════════════════════════
-- FIX 3 (High): evacuation_center_checkins — restrict SELECT
-- ══════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS "read_checkins" ON public.evacuation_center_checkins;

CREATE POLICY "staff_read_checkins"
  ON public.evacuation_center_checkins
  FOR SELECT
  TO authenticated
  USING (
    ((auth.jwt() -> 'app_metadata'::text) ->> 'role'::text)
    = ANY (ARRAY['admin'::text, 'superadmin'::text, 'response_agency'::text])
  );

-- ══════════════════════════════════════════════════════════════════
-- FIX 4 (High): evacuation_center_checkouts — restrict SELECT
-- ══════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS "read_checkouts" ON public.evacuation_center_checkouts;

CREATE POLICY "staff_read_checkouts"
  ON public.evacuation_center_checkouts
  FOR SELECT
  TO authenticated
  USING (
    ((auth.jwt() -> 'app_metadata'::text) ->> 'role'::text)
    = ANY (ARRAY['admin'::text, 'superadmin'::text, 'response_agency'::text])
  );

-- ══════════════════════════════════════════════════════════════════
-- FIX 5 (Medium): response_agencies — restrict INSERT to admins only
-- ══════════════════════════════════════════════════════════════════
DROP POLICY IF EXISTS "service insert agencies" ON public.response_agencies;

CREATE POLICY "admins_insert_agencies"
  ON public.response_agencies
  FOR INSERT
  TO authenticated
  WITH CHECK (
    ((auth.jwt() -> 'app_metadata'::text) ->> 'role'::text)
    = ANY (ARRAY['admin'::text, 'superadmin'::text])
  );

-- ══════════════════════════════════════════════════════════════════
-- VERIFY: confirm all 5 fixes applied correctly
-- ══════════════════════════════════════════════════════════════════
SELECT tablename, policyname, cmd, roles, qual AS "USING"
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'victims',
    'evacuation_center_checkins',
    'evacuation_center_checkouts',
    'response_agencies'
  )
ORDER BY tablename, cmd;
