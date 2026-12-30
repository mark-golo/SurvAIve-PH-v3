-- ============================================================
--  SurvAIve PH — Local XAMPP MySQL Schema  (definitive)
--  Database: survAIve_ph
--
--  Fresh install:
--    Run the entire file in phpMyAdmin (Import or SQL tab).
--
--  Upgrade existing database (already initialized from survAIve_ph.sql):
--    Scroll to the bottom ALTER TABLE section and run those statements —
--    they use IF NOT EXISTS so they are safe to run on any existing DB.
--
--  Purpose: Enables offline / Wi-Fi-hotspot mode.
--    Victims connect to the Admin's hotspot → POST SOS here.
--    Admin dashboard reads from here when internet is unavailable.
--    Staff credentials and SOS records sync automatically from the live
--    Supabase project when the admin has internet, so no seed data is needed.
-- ============================================================

CREATE DATABASE IF NOT EXISTS survAIve_ph CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE survAIve_ph;

-- ── Provinces (helper / offline location picker) ───────────────────────────────
CREATE TABLE IF NOT EXISTS provinces (
  id   INT         AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

-- ── Super Admins (DOST Provincial Director level) ─────────────────────────────
CREATE TABLE IF NOT EXISTS superadmins (
  id             INT          AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(200) NOT NULL,
  contact_number VARCHAR(20)  DEFAULT NULL,
  gmail          VARCHAR(200) DEFAULT NULL,
  province       VARCHAR(100) DEFAULT NULL,
  municipality   VARCHAR(100) DEFAULT NULL,   -- added: needed for staff sync
  password_hash  VARCHAR(255) DEFAULT NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_verified    TINYINT(1)   NOT NULL DEFAULT 1,
  trust_score    VARCHAR(20)  DEFAULT 'HIGH',
  created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_contact (contact_number),
  INDEX idx_province (province)
) ENGINE=InnoDB;

-- ── Response Agencies (MDRRMO, Hospital, BFP, PNP, PCG) ─────────────────────
CREATE TABLE IF NOT EXISTS response_agencies (
  id             INT          AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(200) NOT NULL,
  contact_number VARCHAR(20)  NOT NULL,
  agency_type    ENUM('mdrrmo','hospital','bfp','pnp','pcg') NOT NULL,
  province       VARCHAR(100) DEFAULT NULL,
  municipality   VARCHAR(100) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_contact (contact_number),
  INDEX idx_municipality (municipality),
  INDEX idx_agency_type (agency_type)
) ENGINE=InnoDB;

-- ── Admins (DRRM Municipal level) ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admins (
  id             INT          AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(200) NOT NULL,
  contact_number VARCHAR(20)  DEFAULT NULL,
  gmail          VARCHAR(200) DEFAULT NULL,
  province       VARCHAR(100) DEFAULT NULL,
  municipality   VARCHAR(100) DEFAULT NULL,
  password_hash  VARCHAR(255) DEFAULT NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_verified    TINYINT(1)   NOT NULL DEFAULT 1,
  trust_score    VARCHAR(20)  DEFAULT 'HIGH',
  created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_contact (contact_number),
  INDEX idx_municipality (municipality)
) ENGINE=InnoDB;

-- ── Responders (rescue / emergency workers) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS responders (
  id                INT          AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(200) NOT NULL,
  contact_number    VARCHAR(20)  DEFAULT NULL,
  gmail             VARCHAR(200) DEFAULT NULL,
  province          VARCHAR(100) DEFAULT NULL,
  municipality      VARCHAR(100) DEFAULT NULL,
  barangay          VARCHAR(100) DEFAULT NULL,
  password_hash     VARCHAR(255) DEFAULT NULL,
  status            ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_verified       TINYINT(1)   NOT NULL DEFAULT 1,
  trust_score       VARCHAR(20)  DEFAULT 'HIGH',
  team_id           VARCHAR(50)  DEFAULT NULL,
  unit_name         VARCHAR(100) DEFAULT NULL,
  assigned_zone     VARCHAR(200) DEFAULT NULL,
  assigned_barangay VARCHAR(100) DEFAULT NULL,
  agency_type       VARCHAR(20)  DEFAULT NULL,
  duty_status       ENUM('on_duty','standby') NOT NULL DEFAULT 'standby',
  -- GPS columns synced from Supabase (not in original survAIve_ph.sql)
  lat               DOUBLE       DEFAULT NULL,
  lng               DOUBLE       DEFAULT NULL,
  last_seen_at      TIMESTAMP    NULL DEFAULT NULL,
  created_at        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_contact (contact_number),
  INDEX idx_municipality (municipality),
  INDEX idx_duty (duty_status)
) ENGINE=InnoDB;

-- ── Victims (registered community members) ────────────────────────────────────
CREATE TABLE IF NOT EXISTS victims (
  id                              INT              AUTO_INCREMENT PRIMARY KEY,
  victim_id                       VARCHAR(20)      UNIQUE DEFAULT NULL,
  name                            VARCHAR(200)     NOT NULL,
  contact_number                  VARCHAR(20)      DEFAULT NULL,
  gmail                           VARCHAR(200)     DEFAULT NULL,
  province                        VARCHAR(100)     DEFAULT NULL,
  municipality                    VARCHAR(100)     DEFAULT NULL,
  barangay                        VARCHAR(100)     DEFAULT NULL,
  sitio                           VARCHAR(100)     DEFAULT NULL,
  household_count                 TINYINT UNSIGNED DEFAULT 1,
  vulnerabilities                 JSON             DEFAULT NULL,
  medical_conditions              TEXT             DEFAULT NULL,
  emergency_contact_name          VARCHAR(200)     DEFAULT NULL,
  emergency_contact_number        VARCHAR(20)      DEFAULT NULL,
  emergency_contact_relationship  VARCHAR(50)      DEFAULT NULL,
  pin_hash                        VARCHAR(255)     DEFAULT NULL,
  device_key_hash                 VARCHAR(64)      DEFAULT NULL,
  pin_salt                        VARCHAR(64)      DEFAULT NULL,
  status                          ENUM('active','sos_sent','rescued','unknown') NOT NULL DEFAULT 'active',
  welfare_status                  ENUM('safe','unsafe','unknown') NOT NULL DEFAULT 'unknown',
  is_verified                     TINYINT(1)       NOT NULL DEFAULT 0,
  trust_score                     VARCHAR(20)      DEFAULT 'LOW',
  created_at                      TIMESTAMP        DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_contact (contact_number),
  INDEX idx_victim_id (victim_id),
  INDEX idx_municipality (municipality),
  INDEX idx_barangay (barangay),
  INDEX idx_status (status)
) ENGINE=InnoDB;

-- ── OTP Requests (victim PIN / OTP login — ephemeral) ─────────────────────────
CREATE TABLE IF NOT EXISTS otp_requests (
  id         INT          AUTO_INCREMENT PRIMARY KEY,
  contact    VARCHAR(20)  NOT NULL,
  otp        VARCHAR(255) NOT NULL,
  expires_at DATETIME     NOT NULL,
  UNIQUE KEY uq_contact (contact)
) ENGINE=InnoDB;

-- ── SOS Reports ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sos_reports (
  id                     INT              AUTO_INCREMENT PRIMARY KEY,
  user_id                INT              DEFAULT NULL,
  name                   VARCHAR(200)     DEFAULT NULL,
  barangay               VARCHAR(100)     DEFAULT NULL,
  municipality           VARCHAR(100)     DEFAULT NULL,
  province               VARCHAR(100)     DEFAULT NULL,
  lat                    DECIMAL(10,7)    DEFAULT NULL,
  lng                    DECIMAL(10,7)    DEFAULT NULL,
  status                 ENUM('injured','trapped','missing','safe','unknown') NOT NULL DEFAULT 'unknown',
  people_count           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  victim_age_group       VARCHAR(10)      NOT NULL DEFAULT 'adult',
  special_conditions     VARCHAR(255)     NOT NULL DEFAULT '',
  notes                  TEXT             DEFAULT NULL,
  is_verified            TINYINT(1)       NOT NULL DEFAULT 0,
  trust_score            VARCHAR(20)      DEFAULT 'LOW',
  ai_priority_score      TINYINT UNSIGNED NOT NULL DEFAULT 50,
  assigned_responder_id  INT              DEFAULT NULL,
  rescue_status          ENUM('pending','acknowledged','en_route','on_scene','rescued','cannot_reach') NOT NULL DEFAULT 'pending',
  field_notes            TEXT             DEFAULT NULL,
  service_type           JSON             DEFAULT NULL,
  -- SOS dedup UUID (client-generated; also the guest SOS lookup key)
  sos_dedup_id           VARCHAR(36)      DEFAULT NULL,
  -- offline-tracking columns (not in Supabase)
  dismissed              TINYINT(1)       NOT NULL DEFAULT 0,
  flagged                TINYINT(1)       NOT NULL DEFAULT 0,
  removed_from_view      TINYINT(1)       NOT NULL DEFAULT 0,
  synced_to_cloud        TINYINT(1)       NOT NULL DEFAULT 0,
  timestamp              TIMESTAMP        DEFAULT CURRENT_TIMESTAMP,
  synced_at              TIMESTAMP        NULL DEFAULT NULL,
  -- AI Emergency Intelligence traceability fields (Blueprint §6.1)
  ai_classification      VARCHAR(50)      DEFAULT NULL,
  ai_confidence          TINYINT UNSIGNED DEFAULT NULL,
  ai_rules_version       VARCHAR(20)      DEFAULT NULL,
  ai_review_status       ENUM('unreviewed','confirmed','corrected','rejected') NOT NULL DEFAULT 'unreviewed',
  ai_review_note         TEXT             DEFAULT NULL,
  ai_reviewed_by         VARCHAR(100)     DEFAULT NULL,
  ai_reviewed_at         TIMESTAMP        NULL DEFAULT NULL,
  INDEX idx_municipality (municipality),
  INDEX idx_province (province),
  INDEX idx_rescue_status (rescue_status),
  INDEX idx_priority (ai_priority_score),
  INDEX idx_verified (is_verified),
  UNIQUE KEY uk_sos_dedup_id (sos_dedup_id),
  FOREIGN KEY (user_id)               REFERENCES victims(id)    ON DELETE SET NULL,
  FOREIGN KEY (assigned_responder_id) REFERENCES responders(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ── SOS Status Events (stage-transition log — mirrors the Supabase table) ────
CREATE TABLE IF NOT EXISTS `sos_status_events` (
  `id`                  INT           AUTO_INCREMENT PRIMARY KEY,
  `sos_id`              INT           NOT NULL,
  `event_type`          VARCHAR(50)   NOT NULL,
  `old_status`          VARCHAR(30)   DEFAULT NULL,
  `new_status`          VARCHAR(30)   NOT NULL,
  `message`             TEXT          DEFAULT NULL,
  `actor_role`          VARCHAR(30)   DEFAULT NULL,
  `actor_name_snapshot` VARCHAR(100)  DEFAULT NULL,
  `source`              ENUM('online','offline_sync','system') NOT NULL DEFAULT 'online',
  `created_at`          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`sos_id`) REFERENCES `sos_reports`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Welfare Checks (daily victim check-ins) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS welfare_checks (
  id           INT  AUTO_INCREMENT PRIMARY KEY,
  victim_id    INT  NOT NULL,
  municipality VARCHAR(100) DEFAULT NULL,
  check_date   DATE NOT NULL DEFAULT (CURDATE()),
  UNIQUE KEY uq_victim_date (victim_id, check_date),
  FOREIGN KEY (victim_id) REFERENCES victims(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Evacuation Centers ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS evacuation_centers (
  id                   INT          AUTO_INCREMENT PRIMARY KEY,
  name                 VARCHAR(200) NOT NULL,
  province             VARCHAR(100) DEFAULT NULL,
  municipality         VARCHAR(100) DEFAULT NULL,
  barangay             VARCHAR(100) DEFAULT NULL,
  address              TEXT         DEFAULT NULL,
  lat                  DECIMAL(10,7) DEFAULT NULL,
  lng                  DECIMAL(10,7) DEFAULT NULL,
  capacity             INT          DEFAULT NULL,
  current_occupancy    INT          NOT NULL DEFAULT 0,
  contact_number       VARCHAR(20)  DEFAULT NULL,
  status               ENUM('open','closed','full') NOT NULL DEFAULT 'open',
  safety_status        VARCHAR(20)  NOT NULL DEFAULT 'Unverified',
  operational_status   VARCHAR(20)  NOT NULL DEFAULT 'Operational',
  accessibility_status VARCHAR(20)  NOT NULL DEFAULT 'Unverified',
  overall_status       VARCHAR(25)  NOT NULL DEFAULT 'Unverified',
  last_verified_at     TIMESTAMP    NULL DEFAULT NULL,
  last_updated_at      TIMESTAMP    NULL DEFAULT NULL,
  created_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_municipality (municipality)
) ENGINE=InnoDB;

-- ── Smart Evacuation Centers — Support Tables ─────────────────────────────────
CREATE TABLE IF NOT EXISTS evacuation_center_assessments (
  id                   INT          AUTO_INCREMENT PRIMARY KEY,
  center_id            INT          NOT NULL,
  safety_status        VARCHAR(20)  NOT NULL DEFAULT 'Unverified',
  operational_status   VARCHAR(20)  NOT NULL DEFAULT 'Operational',
  accessibility_status VARCHAR(20)  NOT NULL DEFAULT 'Unverified',
  hazard_report        TEXT         DEFAULT NULL,
  assessment_result    VARCHAR(25)  NOT NULL DEFAULT 'Unverified',
  assessment_source    VARCHAR(50)  DEFAULT NULL,
  assessed_by          INT          DEFAULT NULL,
  verified_by          INT          DEFAULT NULL,
  assessed_at          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verified_at          TIMESTAMP    NULL DEFAULT NULL,
  FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE,
  INDEX idx_center (center_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evacuation_center_resources (
  id                  INT           AUTO_INCREMENT PRIMARY KEY,
  center_id           INT           NOT NULL,
  resource_name       VARCHAR(100)  NOT NULL,
  quantity_available  DECIMAL(10,2) NOT NULL DEFAULT 0,
  unit                VARCHAR(30)   NOT NULL DEFAULT 'units',
  availability_status VARCHAR(20)   NOT NULL DEFAULT 'Available',
  last_updated_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE,
  INDEX idx_center (center_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evacuation_occupancy_logs (
  id                 INT         AUTO_INCREMENT PRIMARY KEY,
  center_id          INT         NOT NULL,
  previous_occupancy INT         NOT NULL DEFAULT 0,
  updated_occupancy  INT         NOT NULL DEFAULT 0,
  maximum_capacity   INT         NOT NULL DEFAULT 0,
  available_spaces   INT         NOT NULL DEFAULT 0,
  updated_by_role    VARCHAR(50) DEFAULT NULL,
  recorded_at        TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE,
  INDEX idx_center (center_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evacuation_capacity_forecasts (
  id                  INT         AUTO_INCREMENT PRIMARY KEY,
  center_id           INT         NOT NULL,
  current_occupancy   INT         NOT NULL DEFAULT 0,
  projected_incoming  INT         NOT NULL DEFAULT 0,
  projected_occupancy INT         NOT NULL DEFAULT 0,
  maximum_capacity    INT         NOT NULL DEFAULT 0,
  projected_remaining INT         NOT NULL DEFAULT 0,
  forecast_status     VARCHAR(25) NOT NULL DEFAULT 'Can Accommodate',
  forecast_method     VARCHAR(30) NOT NULL DEFAULT 'deterministic',
  generated_at        TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE,
  INDEX idx_center (center_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evacuation_history (
  id                     INT          AUTO_INCREMENT PRIMARY KEY,
  center_id              INT          NOT NULL,
  event_name             VARCHAR(200) NOT NULL,
  event_date             DATE         NOT NULL,
  previous_occupancy     INT          NOT NULL DEFAULT 0,
  maximum_occupancy      INT          NOT NULL DEFAULT 0,
  total_evacuees         INT          NOT NULL DEFAULT 0,
  resource_summary       JSON         DEFAULT NULL,
  utilization_percentage DECIMAL(5,2) NOT NULL DEFAULT 0,
  recorded_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE,
  INDEX idx_center (center_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Escalations (admin → superadmin, online-only REST flow) ───────────────────
CREATE TABLE IF NOT EXISTS escalations (
  id                INT  AUTO_INCREMENT PRIMARY KEY,
  municipality      VARCHAR(100) NOT NULL,
  incident_summary  TEXT         NOT NULL,
  escalation_reason TEXT         DEFAULT NULL,
  response_notes    TEXT         DEFAULT NULL,
  acknowledged      TINYINT(1)   NOT NULL DEFAULT 0,
  escalated_by      INT          DEFAULT NULL,
  timestamp         TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (escalated_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ── Audit / Activity Logs ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity_logs (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_id     VARCHAR(100) DEFAULT NULL,
  actor_role   VARCHAR(50)  DEFAULT NULL,
  action       TEXT         NOT NULL,
  target_table VARCHAR(100) DEFAULT NULL,
  target_id    VARCHAR(50)  DEFAULT NULL,
  details      JSON         DEFAULT NULL,
  created_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_actor   (actor_id),
  INDEX idx_table   (target_table),
  INDEX idx_created (created_at)
) ENGINE=InnoDB;

-- ============================================================
--  Staff credentials and SOS records sync automatically from
--  the live Supabase project on every online login and every
--  Command Center data fetch. No manual seed data is needed.
-- ============================================================

-- ============================================================
--  UPGRADE EXISTING DATABASE
--
--  If you already initialized the database from survAIve_ph.sql,
--  run these ALTER TABLE statements to add the missing columns.
--  They use IF NOT EXISTS and are safe to run multiple times.
-- ============================================================

ALTER TABLE superadmins
  ADD COLUMN IF NOT EXISTS municipality VARCHAR(100) DEFAULT NULL AFTER province,
  ADD COLUMN IF NOT EXISTS is_verified  TINYINT(1)   NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN IF NOT EXISTS trust_score  VARCHAR(20)  DEFAULT 'HIGH'     AFTER is_verified;

ALTER TABLE admins
  ADD COLUMN IF NOT EXISTS is_verified TINYINT(1) NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN IF NOT EXISTS trust_score VARCHAR(20) DEFAULT 'HIGH'    AFTER is_verified;

ALTER TABLE responders
  ADD COLUMN IF NOT EXISTS lat             DOUBLE    DEFAULT NULL AFTER assigned_barangay,
  ADD COLUMN IF NOT EXISTS lng             DOUBLE    DEFAULT NULL AFTER lat,
  ADD COLUMN IF NOT EXISTS last_seen_at    TIMESTAMP NULL DEFAULT NULL AFTER lng;

ALTER TABLE victims
  ADD COLUMN IF NOT EXISTS gmail       VARCHAR(200) DEFAULT NULL AFTER contact_number,
  ADD COLUMN IF NOT EXISTS pin_hash    VARCHAR(255) DEFAULT NULL AFTER emergency_contact_relationship,
  ADD COLUMN IF NOT EXISTS is_verified TINYINT(1)   NOT NULL DEFAULT 0 AFTER status,
  ADD COLUMN IF NOT EXISTS trust_score VARCHAR(20)  DEFAULT 'LOW'      AFTER is_verified;

ALTER TABLE sos_reports
  ADD COLUMN IF NOT EXISTS assigned_responder_id INT          DEFAULT NULL     AFTER ai_priority_score,
  ADD COLUMN IF NOT EXISTS field_notes           TEXT         DEFAULT NULL     AFTER rescue_status,
  ADD COLUMN IF NOT EXISTS confirmed_by_name     VARCHAR(200) DEFAULT NULL     AFTER field_notes,
  ADD COLUMN IF NOT EXISTS confirmed_at          TIMESTAMP    NULL DEFAULT NULL AFTER confirmed_by_name,
  ADD COLUMN IF NOT EXISTS dismissed             TINYINT(1)   NOT NULL DEFAULT 0 AFTER confirmed_at,
  ADD COLUMN IF NOT EXISTS synced_to_cloud       TINYINT(1)   NOT NULL DEFAULT 0 AFTER dismissed,
  ADD COLUMN IF NOT EXISTS synced_at             TIMESTAMP    NULL DEFAULT NULL AFTER synced_to_cloud,
  ADD COLUMN IF NOT EXISTS sos_dedup_id          VARCHAR(36)  DEFAULT NULL,
  -- service_type: replace VARCHAR with JSON for multi-select array storage
  MODIFY COLUMN service_type JSON DEFAULT NULL;

ALTER TABLE sos_reports
  ADD UNIQUE KEY IF NOT EXISTS uk_sos_dedup_id (sos_dedup_id);

ALTER TABLE evacuation_centers
  ADD COLUMN IF NOT EXISTS address        TEXT        DEFAULT NULL AFTER barangay,
  ADD COLUMN IF NOT EXISTS contact_number VARCHAR(20) DEFAULT NULL AFTER capacity;

-- ── Province Reports (daily snapshots saved by the Superadmin Provincial Dashboard) ──
CREATE TABLE IF NOT EXISTS province_reports (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  province    VARCHAR(120)  NOT NULL,
  date        DATE          NOT NULL,
  label       VARCHAR(80)   NOT NULL DEFAULT '',
  total       INT UNSIGNED  NOT NULL DEFAULT 0,
  critical    INT UNSIGNED  NOT NULL DEFAULT 0,
  rescued     INT UNSIGNED  NOT NULL DEFAULT 0,
  reporting   INT UNSIGNED  NOT NULL DEFAULT 0,
  saved_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_province_date (province, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Response Feedback (citizen ratings on completed rescues) ──────────────────
CREATE TABLE IF NOT EXISTS response_feedback (
  id                  CHAR(36)         NOT NULL,
  sos_id              BIGINT           NOT NULL,
  victim_id           BIGINT UNSIGNED  NULL,
  target_type         ENUM('responder','agency') NOT NULL,
  target_id           VARCHAR(255)     NOT NULL,
  rating              TINYINT UNSIGNED NOT NULL,
  comments            TEXT             DEFAULT NULL,
  display_anonymously TINYINT(1)       NOT NULL DEFAULT 0,
  moderation_status   ENUM('visible','flagged','hidden') NOT NULL DEFAULT 'visible',
  moderation_reason   TEXT             DEFAULT NULL,
  moderated_by        BIGINT UNSIGNED  DEFAULT NULL,
  moderated_at        DATETIME         DEFAULT NULL,
  created_at          DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sos_victim_target (sos_id, victim_id, target_type, target_id(100)),
  INDEX idx_rf_sos_id (sos_id),
  INDEX idx_rf_target (target_type, target_id(50)),
  INDEX idx_rf_victim (victim_id),
  CONSTRAINT fk_rf_sos FOREIGN KEY (sos_id) REFERENCES sos_reports(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
