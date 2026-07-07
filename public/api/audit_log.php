<?php
require __DIR__ . '/_bootstrap.php';
require __DIR__ . '/_audit.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$u = current_user();
audit_ensure_table();

if ($method === 'POST') {
    $in = read_json();
    $action = trim((string)($in['action'] ?? ''));
    if ($action === '') json_error('Acao de auditoria obrigatoria.', 422);
    $metadata = $in['metadata'] ?? [];
    if (!is_array($metadata)) $metadata = ['value' => $metadata];
    $sessionId = trim((string)($in['sessionId'] ?? '')) ?: null;
    $page = trim((string)($in['page'] ?? '')) ?: null;
    audit_insert($u, $action, $metadata, $sessionId, $page);
    json_ok(['ok' => true]);
}

if ($method === 'GET') {
    if (!audit_is_master($u)) {
        json_error('Historico de auditoria restrito ao usuario master.', 403);
    }

    $limit = (int)($_GET['limit'] ?? 500);
    if ($limit < 1) $limit = 100;
    if ($limit > 2000) $limit = 2000;

    $where = [];
    $params = [];

    $action = trim((string)($_GET['action'] ?? ''));
    if ($action !== '') {
        $where[] = '`action` = ?';
        $params[] = $action;
    }

    $userEmail = trim((string)($_GET['userEmail'] ?? ''));
    if ($userEmail !== '') {
        $where[] = '`user_email` = ?';
        $params[] = $userEmail;
    }

    $from = trim((string)($_GET['from'] ?? ''));
    if ($from !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
        $where[] = '`created_at` >= ?';
        $params[] = $from . ' 00:00:00';
    }

    $to = trim((string)($_GET['to'] ?? ''));
    if ($to !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
        $where[] = '`created_at` <= ?';
        $params[] = $to . ' 23:59:59';
    }

    $q = trim((string)($_GET['q'] ?? ''));
    if ($q !== '') {
        $where[] = '(`user_name` LIKE ? OR `user_email` LIKE ? OR `action` LIKE ? OR `page` LIKE ? OR `metadata` LIKE ?)';
        $like = '%' . $q . '%';
        array_push($params, $like, $like, $like, $like, $like);
    }

    $sql = 'SELECT * FROM audit_logs';
    if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
    $sql .= ' ORDER BY created_at DESC, id DESC LIMIT ' . $limit;

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    $logs = array_map('audit_public_row', $rows);

    json_ok(['ok' => true, 'logs' => $logs]);
}

json_error('Metodo nao permitido', 405);
