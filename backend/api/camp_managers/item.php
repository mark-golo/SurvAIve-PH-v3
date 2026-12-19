<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db  = getDB();
$id  = (int)($_GET['id'] ?? 0);
if (!$id) { errorResponse('Invalid ID', 400); }

if ($method === 'GET') {
    $auth = requireAuth(['admin', 'superadmin', 'camp_manager']);
    if ($auth['role'] === 'camp_manager' && $auth['id'] !== $id) {
        errorResponse('Forbidden', 403);
    }
    $st = $db->prepare("
        SELECT cm.id, cm.name, cm.contact_number, cm.gmail, cm.province, cm.municipality, cm.status,
               GROUP_CONCAT(cma.center_id) AS center_ids
        FROM camp_managers cm
        LEFT JOIN camp_manager_assignments cma ON cma.camp_manager_id = cm.id
        WHERE cm.id = ?
        GROUP BY cm.id
    ");
    $st->execute([$id]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) { errorResponse('Not found', 404); }
    $row['center_ids'] = $row['center_ids'] ? array_map('intval', explode(',', $row['center_ids'])) : [];
    jsonResponse($row);
}

elseif ($method === 'PUT') {
    requireAuth(['admin', 'superadmin']);
    $b = json_decode(file_get_contents('php://input'), true) ?? [];

    $fields = []; $params = [];
    foreach (['name','contact_number','gmail','province','municipality','status'] as $f) {
        if (array_key_exists($f, $b)) { $fields[] = "$f = ?"; $params[] = $b[$f]; }
    }
    if (!empty($b['password'])) {
        $fields[] = 'password_hash = ?';
        $params[]  = password_hash($b['password'], PASSWORD_DEFAULT);
    }
    if ($fields) {
        $params[] = $id;
        $db->prepare("UPDATE camp_managers SET " . implode(', ', $fields) . " WHERE id = ?")
           ->execute($params);
    }

    // Replace assignments if center_ids provided
    if (isset($b['center_ids']) && is_array($b['center_ids'])) {
        $db->prepare("DELETE FROM camp_manager_assignments WHERE camp_manager_id = ?")->execute([$id]);
        $ins = $db->prepare("INSERT IGNORE INTO camp_manager_assignments (camp_manager_id, center_id) VALUES (?, ?)");
        foreach ($b['center_ids'] as $cid) {
            $ins->execute([$id, (int)$cid]);
        }
    }

    jsonResponse(['message' => 'Updated']);
}

elseif ($method === 'DELETE') {
    requireAuth(['admin', 'superadmin']);
    $db->prepare("DELETE FROM camp_managers WHERE id = ?")->execute([$id]);
    jsonResponse(['message' => 'Deleted']);
}

else {
    errorResponse('Method not allowed', 405);
}
