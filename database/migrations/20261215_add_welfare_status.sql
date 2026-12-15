-- Add welfare_status column to victims table.
-- Keeps victim welfare check-in ('safe'/'unsafe') separate from rescue status
-- ('sos_sent'/'rescued'/'unknown') so the two concepts don't collide.
ALTER TABLE victims
  ADD COLUMN IF NOT EXISTS welfare_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (welfare_status IN ('safe', 'unsafe', 'unknown'));

-- Recreate update_victim_safety_status to target the new column.
-- The old version validated against ('sos_sent','rescued','unknown') and updated
-- victims.status — both wrong for a welfare check-in feature.
CREATE OR REPLACE FUNCTION update_victim_safety_status(
  p_victim_id TEXT,
  p_new_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_new_status NOT IN ('safe', 'unsafe') THEN
    RAISE EXCEPTION 'Invalid welfare status: %', p_new_status;
  END IF;
  UPDATE victims SET welfare_status = p_new_status WHERE victim_id = p_victim_id;
END;
$$;

GRANT EXECUTE ON FUNCTION update_victim_safety_status(TEXT, TEXT) TO anon;
