-- Add welfare_status column to victims table (MySQL/XAMPP local schema).
-- Keeps victim welfare check-in separate from rescue status.
ALTER TABLE victims
  ADD COLUMN IF NOT EXISTS welfare_status ENUM('safe','unsafe','unknown')
    NOT NULL DEFAULT 'unknown';
