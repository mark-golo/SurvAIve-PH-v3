<?php
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../middleware/auth.php';

$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $where  = [];
    $params = [];
    if (!empty($_GET['center_id'])) { $where[] = 'center_id=?'; $params[] = (int)$_GET['center_id']; }
    if (!empty($_GET['category']))  { $where[] = 'category=?';  $params[] = $_GET['category']; }

    $sql = "SELECT id, center_id, resource_name, category, quantity, quantity_available, unit,
                   min_threshold, notes, availability_status, last_updated_at
            FROM evacuation_center_resources"
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . ' ORDER BY resource_name ASC';
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    jsonResponse($stmt->fetchAll());
}

if ($method === 'POST') {
    requireAuth(['admin', 'superadmin', 'camp_manager']);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    if (empty($body['center_id']))     errorResponse('center_id is required');
    if (empty($body['resource_name'])) errorResponse('resource_name is required');

    // Accept 'quantity' or 'quantity_available' (keep both columns in sync)
    $qty = (int)($body['quantity'] ?? $body['quantity_available'] ?? 0);

    try {
        $stmt = $db->prepare("
            INSERT INTO evacuation_center_resources
              (center_id, resource_name, category, quantity, quantity_available, unit,
               min_threshold, notes, availability_status)
            VALUES (?,?,?,?,?,?,?,?,?)
        ");
        $stmt->execute([
            (int)$body['center_id'],
            $body['resource_name'],
            $body['category']            ?? 'other',
            $qty,
            $qty,
            $body['unit']                ?? 'pcs',
            (int)($body['min_threshold'] ?? 0),
            $body['notes']               ?? null,
            $body['availability_status'] ?? 'Available',
        ]);
        jsonResponse(['id' => $db->lastInsertId()], 201);
    } catch (Exception $e) {
        errorResponse($e->getMessage(), 500);
    }
}

errorResponse('Method not allowed', 405);
