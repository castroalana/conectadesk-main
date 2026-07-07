<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');
require_role(['admin']);
$in = read_json();
$id = (string)($in['userId'] ?? '');
$new = (string)($in['newPassword'] ?? '');
if ($id === '' || strlen($new) < 6) json_error('Dados inválidos.');
$hash = password_hash($new, PASSWORD_BCRYPT);
$stmt = db()->prepare('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?');
$stmt->execute([$hash, $id]);
json_ok();
