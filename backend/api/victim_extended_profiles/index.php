<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db = getDB();

if ($method === 'GET') {
    // Victims pass their Supabase UID as ?uid= (or we extract from victim-login token)
    // Admin may also read by uid
    $auth = requireAuth(['victim', 'admin', 'superadmin', 'camp_manager']);
    $uid  = $_GET['uid'] ?? null;
    if (!$uid) errorResponse('uid is required', 422);

    $st = $db->prepare("SELECT * FROM victim_extended_profiles WHERE supabase_uid = ?");
    $st->execute([$uid]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        // Return empty structure so frontend can render blank form
        jsonResponse(['supabase_uid' => $uid, 'household_members' => [], 'emergency_contacts' => [],
            'medical_conditions' => null, 'allergies' => null, 'medications' => null,
            'mobility_needs' => null, 'is_pregnant' => 0, 'has_infants' => 0, 'is_older_adult' => 0]);
        return;
    }
    $row['household_members']  = $row['household_members']  ? json_decode($row['household_members'], true)  : [];
    $row['emergency_contacts'] = $row['emergency_contacts'] ? json_decode($row['emergency_contacts'], true) : [];
    jsonResponse($row);
}

elseif ($method === 'POST' || $method === 'PUT') {
    $auth = requireAuth(['victim', 'admin', 'superadmin']);
    $b    = json_decode(file_get_contents('php://input'), true) ?? [];
    $uid  = $b['supabase_uid'] ?? ($_GET['uid'] ?? null);
    if (!$uid) errorResponse('supabase_uid is required', 422);

    $st = $db->prepare("SELECT id FROM victim_extended_profiles WHERE supabase_uid = ?");
    $st->execute([$uid]);
    $exists = $st->fetchColumn();

    $hm  = isset($b['household_members'])  ? json_encode($b['household_members'])  : null;
    $ec  = isset($b['emergency_contacts']) ? json_encode($b['emergency_contacts']) : null;

    if ($exists) {
        $db->prepare("UPDATE victim_extended_profiles
            SET household_members=COALESCE(?,household_members),
                emergency_contacts=COALESCE(?,emergency_contacts),
                medical_conditions=COALESCE(?,medical_conditions),
                allergies=COALESCE(?,allergies),
                medications=COALESCE(?,medications),
                mobility_needs=COALESCE(?,mobility_needs),
                is_pregnant=COALESCE(?,is_pregnant),
                has_infants=COALESCE(?,has_infants),
                is_older_adult=COALESCE(?,is_older_adult),
                updated_at=NOW()
            WHERE supabase_uid=?")->execute([
            $hm, $ec,
            $b['medical_conditions'] ?? null,
            $b['allergies']          ?? null,
            $b['medications']        ?? null,
            $b['mobility_needs']     ?? null,
            isset($b['is_pregnant'])   ? (int)$b['is_pregnant']   : null,
            isset($b['has_infants'])   ? (int)$b['has_infants']   : null,
            isset($b['is_older_adult'])? (int)$b['is_older_adult']: null,
            $uid,
        ]);
    } else {
        $db->prepare("INSERT INTO victim_extended_profiles
            (supabase_uid, household_members, emergency_contacts, medical_conditions,
             allergies, medications, mobility_needs, is_pregnant, has_infants, is_older_adult)
            VALUES (?,?,?,?,?,?,?,?,?,?)")->execute([
            $uid, $hm, $ec,
            $b['medical_conditions'] ?? null,
            $b['allergies']    ?? null,
            $b['medications']  ?? null,
            $b['mobility_needs'] ?? null,
            (int)($b['is_pregnant']   ?? 0),
            (int)($b['has_infants']   ?? 0),
            (int)($b['is_older_adult'] ?? 0),
        ]);
    }

    jsonResponse(['message' => 'Saved']);
}

else {
    errorResponse('Method not allowed', 405);
}
