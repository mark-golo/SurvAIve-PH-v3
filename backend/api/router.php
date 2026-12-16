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
  'analytics'     => __DIR__ . '/analytics/index.php',
  'feedback'      => __DIR__ . '/feedback/index.php',
  'sync'               => __DIR__ . '/sync/index.php',
  'staff'              => __DIR__ . '/staff/index.php',
  'province_reports'   => __DIR__ . '/province_reports/index.php',
  // SMS Emergency Fallback
  'sos/sms-inbound'    => __DIR__ . '/sos/sms_inbound.php',
  'sos/sms-status'     => __DIR__ . '/sos/sms_status.php',
  'notifications/sms'  => __DIR__ . '/notifications/sms.php',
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

if (isset($routes[$path])) {
  require $routes[$path];
} else {
  errorResponse('Not found', 404);
}
