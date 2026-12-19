<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db = getDB();

if ($method === 'GET') {
    $auth = requireAuth(['admin', 'superadmin', 'camp_manager']);
    // Camp manager can only fetch their own record
    if ($auth['role'] === 'camp_manager') {
        $st = $db->prepare("
            SELECT cm.id, cm.name, cm.contact_number, cm.gmail, cm.province, cm.municipality, cm.status,
                   GROUP_CONCAT(cma.center_id) AS center_ids
            FROM camp_managers cm
            LEFT JOIN camp_manager_assignments cma ON cma.camp_manager_id = cm.id
            WHERE cm.id = ?
            GROUP BY cm.id
        ");
        $st->execute([$auth['id']]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) { errorResponse('Not found', 404); }
        $row['center_ids'] = $row['center_ids'] ? array_map('intval', explode(',', $row['center_ids'])) : [];
        jsonResponse($row);
        return;
    }

    // Admin: list all, optionally filtered by municipality
    $muni = $_GET['municipality'] ?? null;
    $sql  = "SELECT cm.id, cm.name, cm.contact_number, cm.gmail, cm.province, cm.municipality, cm.status,
                    GROUP_CONCAT(cma.center_id) AS center_ids
             FROM camp_managers cm
             LEFT JOIN camp_manager_assignments cma ON cma.camp_manager_id = cm.id";
    $params = [];
    if ($muni) { $sql .= " WHERE cm.municipality = ?"; $params[] = $muni; }
    $sql .= " GROUP BY cm.id ORDER BY cm.name";
    $st = $db->prepare($sql);
    $st->execute($params);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as &$r) {
        $r['center_ids'] = $r['center_ids'] ? array_map('intval', explode(',', $r['center_ids'])) : [];
    }
    jsonResponse($rows);
}

elseif ($method === 'POST') {
    requireAuth(['admin', 'superadmin']);
    $b = json_decode(file_get_contents('php://input'), true) ?? [];
    if (empty($b['name']))     { errorResponse('Name is required', 422); }
    if (empty($b['password'])) { errorResponse('Password is required', 422); }

    $hash = password_hash($b['password'], PASSWORD_DEFAULT);
    $st = $db->prepare("INSERT INTO camp_managers (name, contact_number, gmail, password_hash, province, municipality, status)
                        VALUES (?, ?, ?, ?, ?, ?, ?)");
    $st->execute([
        $b['name'],
        $b['contact_number'] ?? null,
        $b['gmail'] ?? null,
        $hash,
        $b['province'] ?? null,
        $b['municipality'] ?? null,
        $b['status'] ?? 'active',
    ]);
    $newId = (int) $db->lastInsertId();

    // Insert center assignments
    if (!empty($b['center_ids']) && is_array($b['center_ids'])) {
        $ins = $db->prepare("INSERT IGNORE INTO camp_manager_assignments (camp_manager_id, center_id) VALUES (?, ?)");
        foreach ($b['center_ids'] as $cid) {
            $ins->execute([$newId, (int)$cid]);
        }
    }

    jsonResponse(['id' => $newId, 'message' => 'Camp Manager created'], 201);
}

else {
    errorResponse('Method not allowed', 405);
}
