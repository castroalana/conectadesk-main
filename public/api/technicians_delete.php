<?php
// /api/technicians_delete.php
// Apaga um usuário técnico do banco. Apenas admin.
// POST { id: "..." }
require __DIR__ . '/_bootstrap.php';
require_method('POST');

$u = require_role(['admin']);
$body = read_json();
$id = (string)($body['id'] ?? '');
if ($id === '') json_error('Campo "id" é obrigatório.', 422);

$stmt = db()->prepare('DELETE FROM users WHERE id = ? AND role = "tecnico"');
$stmt->execute([$id]);
json_ok(['ok' => true, 'deleted' => $stmt->rowCount()]);
