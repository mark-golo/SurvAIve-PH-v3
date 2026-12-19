<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db   = getDB();
$auth = requireAuth(['admin', 'superadmin', 'camp_manager']);
$id   = (int)($_GET['id'] ?? 0);
if (!$id) { errorResponse('Invalid ID', 400); }

function assertRecordAccess(PDO $db, array $auth, int $id): array {
    $st = $db->prepare("SELECT * FROM evacuee_registrations WHERE id = ?");
    $st->execute([$id]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) { errorResponse('Not found', 404); }
    if (in_array($auth['role'], ['admin', 'superadmin'], true)) return $row;
    // camp_manager: verify center assignment
    $st2 = $db->prepare("SELECT 1 FROM camp_manager_assignments WHERE camp_manager_id = ? AND center_id = ?");
    $st2->execute([$auth['id'], $row['center_id']]);
    if (!$st2->fetch()) errorResponse('Forbidden', 403);
    return $row;
}

if ($method === 'GET') {
    $row = assertRecordAccess($db, $auth, $id);
    $row['dependents_info'] = $row['dependents_info'] ? json_decode($row['dependents_info'], true) : [];
    $row['missing_members'] = $row['missing_members'] ? json_decode($row['missing_members'], true) : [];
    jsonResponse($row);
}

elseif ($method === 'PUT') {
    $row = assertRecordAccess($db, $auth, $id);
    $b   = json_decode(file_get_contents('php://input'), true) ?? [];

    $allowed = ['full_name','age','sex','contact_number','alt_contact','municipality','barangay','address',
                'evacuation_method','household_head_name','household_size','medical_conditions','allergies',
                'medications','mobility_needs','is_pregnant','has_infants','is_older_adult','injury_notes',
                'needs_food','needs_water','needs_bedding','needs_clothing','needs_hygiene','needs_medical',
                'needs_psychosocial','needs_other','has_pets','shelter_area','record_status',
                'departure_at','departure_type','transfer_destination','match_status','victim_account_id'];

    $fields = []; $params = [];
    foreach ($allowed as $f) {
        if (array_key_exists($f, $b)) {
            $fields[] = "$f = ?";
            $params[]  = $b[$f];
        }
    }
    if (array_key_exists('dependents_info', $b)) {
        $fields[] = 'dependents_info = ?';
        $params[]  = json_encode($b['dependents_info']);
    }
    if (array_key_exists('missing_members', $b)) {
        $fields[] = 'missing_members = ?';
        $params[]  = json_encode($b['missing_members']);
    }

    if ($fields) {
        $fields[]  = 'updated_at = NOW()';
        $params[]  = $id;
        $db->prepare("UPDATE evacuee_registrations SET " . implode(', ', $fields) . " WHERE id = ?")
           ->execute($params);
    }

    jsonResponse(['message' => 'Updated']);
}

elseif ($method === 'DELETE') {
    requireAuth(['admin', 'superadmin']);
    $db->prepare("DELETE FROM evacuee_registrations WHERE id = ?")->execute([$id]);
    jsonResponse(['message' => 'Deleted']);
}

else {
    errorResponse('Method not allowed', 405);
}
