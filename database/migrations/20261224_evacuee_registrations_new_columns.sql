-- Add missing columns introduced by the EvacueeManagement v2 form (commit 6d283b1).
-- Run once in the Supabase SQL Editor.

ALTER TABLE public.evacuee_registrations
  ADD COLUMN IF NOT EXISTS needs_none BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS province   TEXT;

-- needs_other was BOOLEAN in the original schema; the new form uses it as a text
-- description. Convert the type, preserving existing TRUE values as 'yes'.
ALTER TABLE public.evacuee_registrations
  ALTER COLUMN needs_other DROP DEFAULT;

ALTER TABLE public.evacuee_registrations
  ALTER COLUMN needs_other TYPE TEXT
  USING CASE WHEN needs_other THEN 'yes' ELSE '' END;

ALTER TABLE public.evacuee_registrations
  ALTER COLUMN needs_other SET DEFAULT '';
