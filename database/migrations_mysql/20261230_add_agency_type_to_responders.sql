ALTER TABLE responders ADD COLUMN IF NOT EXISTS agency_type VARCHAR(20) DEFAULT NULL;
CREATE INDEX IF NOT EXISTS idx_responders_agency_type ON responders (agency_type);
