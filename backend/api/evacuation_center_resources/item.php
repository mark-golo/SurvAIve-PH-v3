<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db     = getDB();
$id     = (int)$_GET['id'];
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $db->prepare("SELECT id, center_id, resource_name, category, quantity, quantity_available,
                                 unit, min_threshold, notes, availability_status, last_updated_at
            FROM evacuation_center_resources WHERE id=?");
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) errorResponse('Not found', 404);
    jsonResponse($row);
}

if ($method === 'PUT') {
    requireAuth(['admin', 'superadmin', 'camp_manager']);
    $body    = json_decode(file_get_contents('php://input'), true) ?? [];
    $sets    = [];
    $params  = [];
    foreach (['resource_name', 'category', 'unit', 'min_threshold', 'notes', 'availability_status'] as $f) {
        if (array_key_exists($f, $body)) { $sets[] = "$f=?"; $params[] = $body[$f]; }
    }
    // Keep quantity and quantity_available in sync
    if (array_key_exists('quantity', $body) || array_key_exists('quantity_available', $body)) {
        $qty = (int)($body['quantity'] ?? $body['quantity_available']);
        $sets[] = 'quantity=?';         $params[] = $qty;
        $sets[] = 'quantity_available=?'; $params[] = $qty;
    }
    if (!$sets) errorResponse('No fields to update');
    $params[] = $id;
    $db->prepare("UPDATE evacuation_center_resources SET " . implode(', ', $sets) . " WHERE id=?")->execute($params);
    jsonResponse(['success' => true]);
}

if ($method === 'DELETE') {
    requireAuth(['admin', 'superadmin', 'camp_manager']);
    $db->prepare("DELETE FROM evacuation_center_resources WHERE id=?")->execute([$id]);
    jsonResponse(['success' => true]);
}

errorResponse('Method not allowed', 405);
