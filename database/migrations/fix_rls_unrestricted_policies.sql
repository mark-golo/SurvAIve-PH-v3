-- Migration: fix unrestricted RLS policies
-- Date: 2026-12-08
-- Fixes: anon UPDATE on sos_reports, unrestricted ALL on welfare_checks

-- Fix 1: sos_reports
DROP POLICY IF EXISTS "anon_update_sos_status" ON public.sos_reports;

CREATE POLICY "sos_reports_update_own"
  ON public.sos_reports
  FOR UPDATE
  TO authenticated
  USING     (auth.uid()::text = user_id::text)
  WITH CHECK (auth.uid()::text = user_id::text);

-- Fix 2: welfare_checks
DROP POLICY IF EXISTS "authenticated can manage welfare checks" ON public.welfare_checks;

CREATE POLICY "welfare_checks_own_rows"
  ON public.welfare_checks
  FOR ALL
  TO authenticated
  USING     (auth.uid()::text = victim_id::text)
  WITH CHECK (auth.uid()::text = victim_id::text);