<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db   = getDB();
$auth = requireAuth(['admin', 'superadmin', 'camp_manager']);

// Helper: get the center IDs this user may access
function getAllowedCenterIds(PDO $db, array $auth): ?array {
    if (in_array($auth['role'], ['admin', 'superadmin'], true)) return null; // null = all
    $st = $db->prepare("SELECT center_id FROM camp_manager_assignments WHERE camp_manager_id = ?");
    $st->execute([$auth['id']]);
    return array_column($st->fetchAll(PDO::FETCH_ASSOC), 'center_id');
}

function assertCenterAccess(PDO $db, array $auth, int $centerId): void {
    if (in_array($auth['role'], ['admin', 'superadmin'], true)) return;
    $st = $db->prepare("SELECT 1 FROM camp_manager_assignments WHERE camp_manager_id = ? AND center_id = ?");
    $st->execute([$auth['id'], $centerId]);
    if (!$st->fetch()) errorResponse('Forbidden: not assigned to this center', 403);
}

if ($method === 'GET') {
    $centerId = isset($_GET['center_id']) ? (int)$_GET['center_id'] : 0;
    $allowed  = getAllowedCenterIds($db, $auth);

    $where = []; $params = [];

    if ($centerId) {
        if ($allowed !== null && !in_array($centerId, $allowed)) {
            errorResponse('Forbidden', 403);
        }
        $where[] = 'er.center_id = ?'; $params[] = $centerId;
    } elseif ($allowed !== null) {
        if (empty($allowed)) { jsonResponse([]); return; }
        $placeholders = implode(',', array_fill(0, count($allowed), '?'));
        $where[] = "er.center_id IN ($placeholders)";
        $params  = array_merge($params, $allowed);
    }

    if (!empty($_GET['municipality'])) {
        $where[] = 'ec.municipality = ?'; $params[] = $_GET['municipality'];
    }
    if (!empty($_GET['record_status'])) {
        $where[] = 'er.record_status = ?'; $params[] = $_GET['record_status'];
    }
    if (!empty($_GET['name'])) {
        $where[] = 'er.full_name LIKE ?'; $params[] = '%' . $_GET['name'] . '%';
    }

    // summary=1 returns aggregated totals only
    if (!empty($_GET['summary'])) {
        $sql = "SELECT
                  COUNT(*)                                                               AS total_evacuees,
                  SUM(er.household_size)                                                AS total_household_members,
                  SUM(CASE WHEN er.departure_at IS NULL THEN 1 ELSE 0 END)             AS total_registered,
                  SUM(CASE WHEN DATE(er.arrival_at) = CURDATE()
                           AND er.departure_at IS NULL THEN 1 ELSE 0 END)              AS arrivals_today,
                  SUM(CASE WHEN DATE(er.departure_at) = CURDATE() THEN 1 ELSE 0 END)  AS departures_today,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_food        ELSE 0 END) AS needs_food,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_water       ELSE 0 END) AS needs_water,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_medical     ELSE 0 END) AS needs_medical,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_psychosocial ELSE 0 END) AS needs_psychosocial,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_clothing    ELSE 0 END) AS needs_clothing,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_bedding     ELSE 0 END) AS needs_bedding,
                  SUM(CASE WHEN er.departure_at IS NULL THEN er.needs_hygiene     ELSE 0 END) AS needs_hygiene,
                  SUM(CASE WHEN er.departure_at IS NULL AND er.needs_other IS NOT NULL
                           AND er.needs_other != '' THEN 1 ELSE 0 END)             AS needs_other_count
                FROM evacuee_registrations er
                LEFT JOIN evacuation_centers ec ON ec.id = er.center_id";
        if ($where) $sql .= " WHERE " . implode(' AND ', $where);
        $st = $db->prepare($sql);
        $st->execute($params);
        jsonResponse($st->fetch(PDO::FETCH_ASSOC));
        return;
    }

    $sql = "SELECT er.*, ec.name AS center_name
            FROM evacuee_registrations er
            LEFT JOIN evacuation_centers ec ON ec.id = er.center_id";
    if ($where) $sql .= " WHERE " . implode(' AND ', $where);
    $sql .= " ORDER BY er.arrival_at DESC";

    $limit = min((int)($_GET['limit'] ?? 100), 500);
    $offset = (int)($_GET['offset'] ?? 0);
    $sql .= " LIMIT $limit OFFSET $offset";

    $st = $db->prepare($sql);
    $st->execute($params);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    // Decode JSON columns
    foreach ($rows as &$r) {
        $r['dependents_info'] = $r['dependents_info'] ? json_decode($r['dependents_info'], true) : [];
        $r['missing_members'] = $r['missing_members'] ? json_decode($r['missing_members'], true) : [];
    }

    jsonResponse($rows);
}

elseif ($method === 'POST') {
    $b = json_decode(file_get_contents('php://input'), true) ?? [];
    if (empty($b['center_id']))  { errorResponse('center_id is required', 422); }
    if (empty($b['full_name']))  { errorResponse('full_name is required', 422); }

    $centerId = (int)$b['center_id'];
    assertCenterAccess($db, $auth, $centerId);

    $st = $db->prepare("INSERT INTO evacuee_registrations
        (center_id, camp_manager_id, victim_account_id, match_status,
         full_name, age, sex, contact_number, alt_contact,
         municipality, barangay, address, evacuation_method,
         household_head_name, household_size,
         dependents_info, missing_members,
         medical_conditions, allergies, medications, mobility_needs,
         is_pregnant, has_infants, is_older_adult, injury_notes,
         needs_food, needs_water, needs_bedding, needs_clothing,
         needs_hygiene, needs_medical, needs_psychosocial, needs_other,
         has_pets, shelter_area, record_status, arrival_at, intake_staff)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");

    $st->execute([
        $centerId,
        $auth['role'] === 'camp_manager' ? $auth['id'] : ($b['camp_manager_id'] ?? null),
        $b['victim_account_id'] ?? null,
        $b['match_status']      ?? 'provisional',
        $b['full_name'],
        $b['age']          ?? null,
        $b['sex']          ?? null,
        $b['contact_number'] ?? null,
        $b['alt_contact']  ?? null,
        $b['municipality'] ?? null,
        $b['barangay']     ?? null,
        $b['address']      ?? null,
        $b['evacuation_method'] ?? 'voluntary',
        $b['household_head_name'] ?? null,
        (int)($b['household_size'] ?? 1),
        isset($b['dependents_info']) ? json_encode($b['dependents_info']) : null,
        isset($b['missing_members']) ? json_encode($b['missing_members']) : null,
        $b['medical_conditions'] ?? null,
        $b['allergies']    ?? null,
        $b['medications']  ?? null,
        $b['mobility_needs'] ?? null,
        (int)($b['is_pregnant']  ?? 0),
        (int)($b['has_infants']  ?? 0),
        (int)($b['is_older_adult'] ?? 0),
        $b['injury_notes'] ?? null,
        (int)($b['needs_food']   ?? 0),
        (int)($b['needs_water']  ?? 0),
        (int)($b['needs_bedding'] ?? 0),
        (int)($b['needs_clothing'] ?? 0),
        (int)($b['needs_hygiene'] ?? 0),
        (int)($b['needs_medical'] ?? 0),
        (int)($b['needs_psychosocial'] ?? 0),
        $b['needs_other']  ?? null,
        (int)($b['has_pets'] ?? 0),
        $b['shelter_area'] ?? null,
        $b['record_status'] ?? 'registered',
        $b['arrival_at']   ?? null,
        $b['intake_staff'] ?? null,
    ]);

    $newId = (int)$db->lastInsertId();

    // Update evacuation_centers current_occupancy
    if (($b['record_status'] ?? 'registered') === 'registered') {
        $db->prepare("UPDATE evacuation_centers SET current_occupancy = current_occupancy + ? WHERE id = ?")
           ->execute([(int)($b['household_size'] ?? 1), $centerId]);
    }

    jsonResponse(['id' => $newId, 'message' => 'Evacuee registered'], 201);
}

else {
    errorResponse('Method not allowed', 405);
}
