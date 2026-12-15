-- Migration: Allow admin to read response_feedback without a Supabase Auth session
-- Root cause: admin users authenticate via PHP JWT (no Supabase session), so
--   auth.uid() is NULL and all existing staff_read policies block their SELECT queries.
--   Victim feedback submitted via Vercel (PHP unavailable) is stored in Supabase;
--   admin must be able to read it even without a session.
-- Feedback ratings/comments are non-sensitive (no location PII, display_anonymously
--   flag already protects victim identity where requested).

-- 1. Remove the session-dependent staff read policy.
DROP POLICY IF EXISTS "staff_read_feedback" ON response_feedback;

-- 2. Remove any prior public-read attempt.
DROP POLICY IF EXISTS "anyone_read_feedback" ON response_feedback;

-- 3. Grant SELECT to both anon and authenticated roles with no restrictions.
--    UPDATE is still gated by admin_moderate_feedback (requires profiles auth).
CREATE POLICY "anyone_read_feedback" ON response_feedback
  FOR SELECT USING (true);

-- 4. Ensure the anon role has SELECT grant (auto_expose_new_tables is off).
GRANT SELECT ON response_feedback TO anon, authenticated;
