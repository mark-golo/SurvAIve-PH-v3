-- Migration: Add victim care tracking columns to sos_reports
-- Adds a separate care_status lifecycle after rescue, plus destination and outcome fields.
-- Run in Supabase SQL Editor.

ALTER TABLE sos_reports
  ADD COLUMN IF NOT EXISTS care_status          TEXT,
  ADD COLUMN IF NOT EXISTS care_destination_type TEXT
    CHECK (care_destination_type IN ('hospital','evacuation_center','on_site','other')),
  ADD COLUMN IF NOT EXISTS care_destination_id  BIGINT REFERENCES evacuation_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS care_destination_name TEXT,
  ADD COLUMN IF NOT EXISTS care_departure_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS care_arrival_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS care_outcome         TEXT
    CHECK (care_outcome IN ('safe','transferred_to_care')),
  ADD COLUMN IF NOT EXISTS care_confirmed_by    TEXT,
  ADD COLUMN IF NOT EXISTS care_confirmed_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS care_notes           TEXT;

ALTER TABLE sos_reports
  ADD CONSTRAINT chk_care_status CHECK (
    care_status IS NULL OR care_status IN (
      'transport_to_hospital','transport_to_evacuation','on_site_assistance','other_assistance',
      'transport_in_progress','arrived_at_destination',
      'assessment_in_progress','assistance_in_progress',
      'awaiting_safety_confirmation','safe','transferred_to_care'
    )
  );
