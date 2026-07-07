<?php
require __DIR__ . '/_bootstrap.php';
require __DIR__ . '/_audit.php';
require_method('POST');

$in = read_json();
$email = trim((string)($in['email'] ?? ''));
$password = (string)($in['password'] ?? '');
if ($email === '' || $password === '') json_error('Informe e-mail e senha.');

$stmt = db()->prepare('SELECT id, name, email, role, avatar, password_hash FROM users WHERE email = ? AND status = "ativo" LIMIT 1');
$stmt->execute([$email]);
$u = $stmt->fetch();
if (!$u || !password_verify($password, $u['password_hash'])) json_error('Credenciais inválidas.', 401);

$token = jwt_sign(['sub' => $u['id'], 'role' => $u['role']]);
unset($u['password_hash']);
audit_insert($u, 'login_success', ['email' => $u['email'] ?? '', 'role' => $u['role'] ?? '']);
json_ok(['token' => $token, 'user' => $u]);
