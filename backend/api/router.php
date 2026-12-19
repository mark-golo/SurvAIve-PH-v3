<?php
require_once __DIR__ . '/../middleware/cors.php';
require_once __DIR__ . '/../middleware/auth.php';

applyCors();

// Auto-apply pending DB schema migrations on first request after deployment.
// Uses a _migrations tracking table so each migration runs exactly once.
_runPendingMigrations();

function _runPendingMigrations(): void {
    try {
        require_once __DIR__ . '/../config/database.php';
        $db = getDB();
        $db->exec("CREATE TABLE IF NOT EXISTS _migrations (
            name       VARCHAR(100) PRIMARY KEY,
            applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB");

        // ── 2026-11-04: acknowledged rescue_status ────────────────────────
        $name = '20261104_add_acknowledged_rescue_status';
        $st = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $st->execute([$name]);
        if (!$st->fetch()) {
            $db->exec("ALTER TABLE sos_reports MODIFY COLUMN rescue_status
                ENUM('pending','acknowledged','en_route','on_scene','rescued','cannot_reach')
                NOT NULL DEFAULT 'pending'");
            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$name]);
        }

        // ── 2026-11-25: SMS emergency fallback fields ─────────────────────
        $name2 = '20261125_add_sms_fields';
        $st2 = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $st2->execute([$name2]);
        if (!$st2->fetch()) {
            // source_channel — tracks whether a report arrived via internet, SMS, or queue sync
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN source_channel ENUM('internet','sms','queue_sync') NOT NULL DEFAULT 'internet'"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN sms_sender_number VARCHAR(20) NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN sms_provider_msg_id VARCHAR(100) NULL"); } catch (\Throwable) {}
            $db->exec("CREATE TABLE IF NOT EXISTS sms_communication_log (
                id               INT          AUTO_INCREMENT PRIMARY KEY,
                report_id        INT          NULL,
                channel          ENUM('native_sms','philsms') NOT NULL,
                direction        ENUM('inbound','outbound')   NOT NULL,
                provider_msg_id  VARCHAR(100) NULL,
                sender_number    VARCHAR(20)  NULL,
                recipient_number VARCHAR(20)  NULL,
                status           VARCHAR(30)  NOT NULL DEFAULT 'pending',
                attempt_count    TINYINT UNSIGNED NOT NULL DEFAULT 1,
                error_code       VARCHAR(50)  NULL,
                created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_sms_report_id (report_id),
                INDEX idx_sms_provider_msg_id (provider_msg_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$name2]);
        }

        // ── 2026-12-15: response_feedback table ──────────────────────────────
        $nameRf = '20261215_create_response_feedback';
        $stRf = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $stRf->execute([$nameRf]);
        if (!$stRf->fetch()) {
            $db->exec("CREATE TABLE IF NOT EXISTS `response_feedback` (
                `id`                  CHAR(36) NOT NULL,
                `sos_id`              BIGINT NOT NULL,
                `victim_id`           BIGINT UNSIGNED NULL,
                `target_type`         ENUM('responder','agency') NOT NULL,
                `target_id`           VARCHAR(255) NOT NULL,
                `rating`              TINYINT UNSIGNED NOT NULL,
                `comments`            TEXT DEFAULT NULL,
                `display_anonymously` TINYINT(1) NOT NULL DEFAULT 0,
                `moderation_status`   ENUM('visible','flagged','hidden') NOT NULL DEFAULT 'visible',
                `moderation_reason`   TEXT DEFAULT NULL,
                `moderated_by`        BIGINT UNSIGNED DEFAULT NULL,
                `moderated_at`        DATETIME DEFAULT NULL,
                `created_at`          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uq_rf` (`sos_id`, `victim_id`, `target_type`, `target_id`(100)),
                INDEX `idx_rf_sos` (`sos_id`),
                CONSTRAINT `fk_rf_sos` FOREIGN KEY (`sos_id`) REFERENCES `sos_reports`(`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$nameRf]);
        }

        // ── 2026-12-16: victim care tracking columns ─────────────────────
        $nameCare = '20261216_add_care_status';
        $stCare = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $stCare->execute([$nameCare]);
        if (!$stCare->fetch()) {
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_status VARCHAR(60) DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_destination_type VARCHAR(20) DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_destination_id BIGINT DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_destination_name VARCHAR(255) DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_departure_at DATETIME DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_arrival_at DATETIME DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_outcome VARCHAR(30) DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_confirmed_by VARCHAR(255) DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_confirmed_at DATETIME DEFAULT NULL"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE sos_reports ADD COLUMN IF NOT EXISTS care_notes TEXT DEFAULT NULL"); } catch (\Throwable) {}
            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$nameCare]);
        }

        // ── 2026-12-19: camp_manager role + evacuee registrations ────────────
        $nameCM = '20261219_camp_manager_role';
        $stCM = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $stCM->execute([$nameCM]);
        if (!$stCM->fetch()) {
            $db->exec("CREATE TABLE IF NOT EXISTS camp_managers (
                id               INT AUTO_INCREMENT PRIMARY KEY,
                name             VARCHAR(255)   NOT NULL,
                contact_number   VARCHAR(30)    NULL,
                gmail            VARCHAR(255)   NULL,
                password_hash    VARCHAR(255)   NOT NULL,
                province         VARCHAR(100)   NULL,
                municipality     VARCHAR(100)   NULL,
                status           ENUM('active','inactive') NOT NULL DEFAULT 'active',
                created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

            $db->exec("CREATE TABLE IF NOT EXISTS camp_manager_assignments (
                id               INT AUTO_INCREMENT PRIMARY KEY,
                camp_manager_id  INT NOT NULL,
                center_id        INT NOT NULL,
                created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_cm_center (camp_manager_id, center_id),
                FOREIGN KEY (camp_manager_id) REFERENCES camp_managers(id) ON DELETE CASCADE,
                FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

            $db->exec("CREATE TABLE IF NOT EXISTS evacuee_registrations (
                id                   INT AUTO_INCREMENT PRIMARY KEY,
                center_id            INT NOT NULL,
                camp_manager_id      INT NULL,
                victim_account_id    BIGINT UNSIGNED NULL,
                match_status         ENUM('matched','provisional','pending') NOT NULL DEFAULT 'provisional',
                full_name            VARCHAR(255) NOT NULL,
                age                  INT NULL,
                sex                  ENUM('male','female','prefer_not_to_say') NULL,
                contact_number       VARCHAR(30) NULL,
                alt_contact          VARCHAR(30) NULL,
                municipality         VARCHAR(100) NULL,
                barangay             VARCHAR(100) NULL,
                address              VARCHAR(255) NULL,
                evacuation_method    ENUM('voluntary','rescued','property_damage','other') NOT NULL DEFAULT 'voluntary',
                household_head_name  VARCHAR(255) NULL,
                household_size       INT NOT NULL DEFAULT 1,
                dependents_info      JSON NULL,
                missing_members      JSON NULL,
                medical_conditions   TEXT NULL,
                allergies            TEXT NULL,
                medications          TEXT NULL,
                mobility_needs       TEXT NULL,
                is_pregnant          TINYINT(1) NOT NULL DEFAULT 0,
                has_infants          TINYINT(1) NOT NULL DEFAULT 0,
                is_older_adult       TINYINT(1) NOT NULL DEFAULT 0,
                injury_notes         TEXT NULL,
                needs_food           TINYINT(1) NOT NULL DEFAULT 0,
                needs_water          TINYINT(1) NOT NULL DEFAULT 0,
                needs_bedding        TINYINT(1) NOT NULL DEFAULT 0,
                needs_clothing       TINYINT(1) NOT NULL DEFAULT 0,
                needs_hygiene        TINYINT(1) NOT NULL DEFAULT 0,
                needs_medical        TINYINT(1) NOT NULL DEFAULT 0,
                needs_psychosocial   TINYINT(1) NOT NULL DEFAULT 0,
                needs_other          TEXT NULL,
                has_pets             TINYINT(1) NOT NULL DEFAULT 0,
                shelter_area         VARCHAR(100) NULL,
                record_status        ENUM('draft','incomplete','registered','needs_verification') NOT NULL DEFAULT 'registered',
                arrival_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
                departure_at         DATETIME NULL,
                departure_type       ENUM('returned_home','transferred','discharged','other') NULL,
                transfer_destination VARCHAR(255) NULL,
                intake_staff         VARCHAR(255) NULL,
                created_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at           DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_er_center (center_id),
                INDEX idx_er_victim (victim_account_id),
                FOREIGN KEY (center_id) REFERENCES evacuation_centers(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

            $db->exec("CREATE TABLE IF NOT EXISTS victim_extended_profiles (
                id                 INT AUTO_INCREMENT PRIMARY KEY,
                supabase_uid       VARCHAR(36) NOT NULL UNIQUE,
                household_members  JSON NULL,
                emergency_contacts JSON NULL,
                medical_conditions TEXT NULL,
                allergies          TEXT NULL,
                medications        TEXT NULL,
                mobility_needs     TEXT NULL,
                is_pregnant        TINYINT(1) NOT NULL DEFAULT 0,
                has_infants        TINYINT(1) NOT NULL DEFAULT 0,
                is_older_adult     TINYINT(1) NOT NULL DEFAULT 0,
                updated_at         DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$nameCM]);
        }

        // ── 2026-12-19: evacuation_center_resources camp-manager columns ─────
        $nameECR = '20261219_ecr_camp_manager_columns';
        $stECR = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $stECR->execute([$nameECR]);
        if (!$stECR->fetch()) {
            try { $db->exec("ALTER TABLE evacuation_center_resources ADD COLUMN IF NOT EXISTS category VARCHAR(50) NOT NULL DEFAULT 'other'"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE evacuation_center_resources ADD COLUMN IF NOT EXISTS quantity INT NOT NULL DEFAULT 0"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE evacuation_center_resources ADD COLUMN IF NOT EXISTS min_threshold INT NOT NULL DEFAULT 0"); } catch (\Throwable) {}
            try { $db->exec("ALTER TABLE evacuation_center_resources ADD COLUMN IF NOT EXISTS notes TEXT NULL"); } catch (\Throwable) {}
            // Backfill quantity from quantity_available for existing rows
            try { $db->exec("UPDATE evacuation_center_resources SET quantity = quantity_available WHERE quantity = 0 AND quantity_available > 0"); } catch (\Throwable) {}
            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$nameECR]);
        }

        // ── 2026-12-19: drop center FK from camp_manager_assignments ────────────
        // Supabase center IDs are stored here but XAMPP evacuation_centers may not
        // have matching rows, causing INSERT IGNORE to silently discard all assignments.
        $nameDrop = '20261219_drop_cma_center_fk';
        $stDrop = $db->prepare("SELECT 1 FROM _migrations WHERE name = ?");
        $stDrop->execute([$nameDrop]);
        if (!$stDrop->fetch()) {
            try {
                $fkRow = $db->query("
                    SELECT CONSTRAINT_NAME
                    FROM information_schema.KEY_COLUMN_USAGE
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME   = 'camp_manager_assignments'
                      AND COLUMN_NAME  = 'center_id'
                      AND REFERENCED_TABLE_NAME = 'evacuation_centers'
                    LIMIT 1
                ")->fetch(PDO::FETCH_ASSOC);
                if ($fkRow && !empty($fkRow['CONSTRAINT_NAME'])) {
                    $db->exec("ALTER TABLE camp_manager_assignments
                        DROP FOREIGN KEY `{$fkRow['CONSTRAINT_NAME']}`");
                }
            } catch (\Throwable) {}
            $db->prepare("INSERT INTO _migrations (name) VALUES (?)")->execute([$nameDrop]);
        }

    } catch (\Throwable $e) {
        // Never break an API request over a migration check
    }
}

$path   = trim($_GET['path'] ?? '', '/');
$method = $_SERVER['REQUEST_METHOD'];

$routes = [
  'auth/login'         => __DIR__ . '/auth/login.php',
  'auth/register'      => __DIR__ . '/auth/register.php',
  'auth/victim-login'  => __DIR__ . '/auth/victim-login.php',
  'auth/otp'           => __DIR__ . '/auth/otp.php',
  'profile'            => __DIR__ . '/profile/index.php',
  'sos'           => __DIR__ . '/sos/index.php',
  'constituents'  => __DIR__ . '/constituents/index.php',
  'responders'    => __DIR__ . '/responders/index.php',
  'superadmins'        => __DIR__ . '/superadmins/index.php',
  'admins'             => __DIR__ . '/admins/index.php',
  'agencies'           => __DIR__ . '/agencies/index.php',
  'evacuation_centers'               => __DIR__ . '/evacuation_centers/index.php',
  'evacuation_center_checkins'       => __DIR__ . '/evacuation_center_checkins/index.php',
  'evacuation_center_checkouts'      => __DIR__ . '/evacuation_center_checkouts/index.php',
  'evacuation_center_occupancy_events' => __DIR__ . '/evacuation_center_occupancy_events/index.php',
  'evacuation_center_resources'      => __DIR__ . '/evacuation_center_resources/index.php',
  'analytics'     => __DIR__ . '/analytics/index.php',
  'feedback'      => __DIR__ . '/feedback/index.php',
  'sync'               => __DIR__ . '/sync/index.php',
  'staff'              => __DIR__ . '/staff/index.php',
  'province_reports'   => __DIR__ . '/province_reports/index.php',
  // SMS Emergency Fallback
  'sos/sms-inbound'    => __DIR__ . '/sos/sms_inbound.php',
  'sos/sms-status'     => __DIR__ . '/sos/sms_status.php',
  'notifications/sms'  => __DIR__ . '/notifications/sms.php',
  // Camp Manager
  'camp_managers'            => __DIR__ . '/camp_managers/index.php',
  'evacuee_registrations'    => __DIR__ . '/evacuee_registrations/index.php',
  'victim_extended_profiles' => __DIR__ . '/victim_extended_profiles/index.php',
];

// Dynamic routes — order matters (most specific first)

// /sos/mine — victim-scoped SOS list (must come before /sos/:id)
if ($path === 'sos/mine') {
  require __DIR__ . '/sos/mine.php';
  exit;
}

if (preg_match('#^feedback/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/feedback/item.php';
  exit;
}

if (preg_match('#^sos/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/sos/item.php';
  exit;
}

if (preg_match('#^escalations/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/analytics/escalation_item.php';
  exit;
}

if (preg_match('#^superadmins/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/superadmins/item.php';
  exit;
}

if (preg_match('#^admins/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/admins/item.php';
  exit;
}

if (preg_match('#^responders/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/responders/item.php';
  exit;
}

if (preg_match('#^constituents/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/constituents/item.php';
  exit;
}

if (preg_match('#^evacuation_centers/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/evacuation_centers/item.php';
  exit;
}

if (preg_match('#^evacuation_center_checkins/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/evacuation_center_checkins/item.php';
  exit;
}

if (preg_match('#^evacuation_center_resources/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/evacuation_center_resources/item.php';
  exit;
}

if (preg_match('#^camp_managers/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/camp_managers/item.php';
  exit;
}

if (preg_match('#^evacuee_registrations/(\d+)$#', $path, $m)) {
  $_GET['id'] = $m[1];
  require __DIR__ . '/evacuee_registrations/item.php';
  exit;
}

if (isset($routes[$path])) {
  require $routes[$path];
} else {
  errorResponse('Not found', 404);
}
