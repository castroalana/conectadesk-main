<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');
$admin = require_role(['admin']);
$in = read_json();
$userId = (string)($in['userId'] ?? '');
$newEmail = trim((string)($in['newEmail'] ?? ''));

if ($userId === '') json_error('userId obrigatório.');
if (!filter_var($newEmail, FILTER_VALIDATE_EMAIL)) json_error('E-mail inválido.');
if (strlen($newEmail) > 190) json_error('E-mail muito longo.');

$dup = db()->prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1');
$dup->execute([$newEmail, $userId]);
if ($dup->fetch()) json_error('Este e-mail já está em uso.', 409);

$upd = db()->prepare('UPDATE users SET email = ?, updated_at = NOW() WHERE id = ?');
$upd->execute([$newEmail, $userId]);
if ($upd->rowCount() === 0) json_error('Usuário não encontrado ou e-mail inalterado.', 404);

json_ok(['ok' => true, 'email' => $newEmail]);
