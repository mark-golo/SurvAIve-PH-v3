-- Rename the SOS dedup UUID column away from its legacy mesh-era name.
-- The column was kept under 'mesh_packet_id' after the Nov 2026 mesh removal
-- (migration 20261116_remove_mesh_system) because it still serves as the
-- client-generated idempotency key for SOS inserts and guest victim lookups.
-- Renaming only the column — no behaviour changes.

ALTER TABLE sos_reports RENAME COLUMN mesh_packet_id TO sos_dedup_id;

-- Drop the auto-named unique constraint added by the earlier migration and
-- replace it with an explicitly named one.
ALTER TABLE sos_reports DROP CONSTRAINT IF EXISTS sos_reports_mesh_packet_id_key;
ALTER TABLE sos_reports ADD CONSTRAINT uq_sos_reports_sos_dedup_id UNIQUE (sos_dedup_id);

COMMENT ON COLUMN sos_reports.sos_dedup_id IS 'Client-generated SOS dedup UUID (idempotency key) — set at submit time to prevent double-inserts and used by guest victims to look up their own reports.';
