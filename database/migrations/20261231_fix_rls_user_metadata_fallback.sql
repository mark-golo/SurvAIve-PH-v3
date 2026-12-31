-- Fix: add user_metadata fallback to responders and response_agencies SELECT policies
-- Root cause: accounts created before on_auth_user_role_sync trigger lack app_metadata.role,
-- so the old policy blocked them entirely. sos_reports already has this dual-metadata pattern.

-- 1. Fix responders SELECT — same dual-metadata pattern as sos_reports
DROP POLICY IF EXISTS "staff read responders" ON responders;
CREATE POLICY "staff read responders"
  ON responders FOR SELECT
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin','superadmin','responder','response_agency')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') IN ('admin','superadmin','responder','response_agency')
  );

-- 2. Fix response_agencies SELECT — allow derivedAgencyType lookup for pre-trigger accounts
DROP POLICY IF EXISTS "agency read own" ON response_agencies;
CREATE POLICY "agency read own"
  ON response_agencies FOR SELECT
  USING (
    (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'response_agency'
      AND contact_number = (auth.jwt() -> 'app_metadata' ->> 'contact_number')
    )
    OR
    (
      (auth.jwt() -> 'user_metadata' ->> 'role') = 'response_agency'
      AND contact_number = (auth.jwt() -> 'user_metadata' ->> 'contact_number')
    )
  );
