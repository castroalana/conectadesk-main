<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');
$u = current_user();
$in = read_json();
$current = (string)($in['currentPassword'] ?? '');
$new = (string)($in['newPassword'] ?? '');
if (strlen($new) < 6) json_error('A nova senha precisa ter pelo menos 6 caracteres.');

$stmt = db()->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
$stmt->execute([$u['id']]);
$row = $stmt->fetch();
if (!$row || !password_verify($current, $row['password_hash'])) json_error('Senha atual incorreta.', 400);

$hash = password_hash($new, PASSWORD_BCRYPT);
$upd = db()->prepare('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?');
$upd->execute([$hash, $u['id']]);
json_ok();
