<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');
$u = current_user();
$in = read_json();
$current = (string)($in['currentPassword'] ?? '');
$newEmail = trim((string)($in['newEmail'] ?? ''));

if (!filter_var($newEmail, FILTER_VALIDATE_EMAIL)) json_error('E-mail inválido.');
if (strlen($newEmail) > 190) json_error('E-mail muito longo.');

// Confere senha atual
$stmt = db()->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
$stmt->execute([$u['id']]);
$row = $stmt->fetch();
if (!$row || !password_verify($current, $row['password_hash'])) {
    json_error('Senha atual incorreta.', 400);
}

// Verifica duplicidade
$dup = db()->prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1');
$dup->execute([$newEmail, $u['id']]);
if ($dup->fetch()) json_error('Este e-mail já está em uso.', 409);

$upd = db()->prepare('UPDATE users SET email = ?, updated_at = NOW() WHERE id = ?');
$upd->execute([$newEmail, $u['id']]);

json_ok(['ok' => true, 'email' => $newEmail]);
