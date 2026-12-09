-- Rename the SOS dedup UUID column away from its legacy mesh-era name.
-- MySQL requires dropping the unique key before renaming the column.

ALTER TABLE sos_reports DROP INDEX uk_mesh_packet_id;
ALTER TABLE sos_reports CHANGE COLUMN mesh_packet_id sos_dedup_id VARCHAR(36) DEFAULT NULL COMMENT 'Client-generated SOS dedup UUID (idempotency key).';
ALTER TABLE sos_reports ADD UNIQUE KEY uk_sos_dedup_id (sos_dedup_id);
