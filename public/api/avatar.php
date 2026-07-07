<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');
$u = current_user();
$in = read_json();
$avatar = (string)($in['avatar'] ?? '');

// Validação básica do data URL (aceita vazio para remover)
if ($avatar !== '' && !preg_match('#^data:image/(png|jpe?g|webp);base64,#i', $avatar)) {
    json_error('Formato de imagem inválido.');
}
// Limite ~ 1.2MB no banco
if (strlen($avatar) > 1_200_000) json_error('Imagem muito grande (máx ~900KB).');

$stmt = db()->prepare('UPDATE users SET avatar = ?, updated_at = NOW() WHERE id = ?');
$stmt->execute([$avatar !== '' ? $avatar : null, $u['id']]);

db()->exec("CREATE TABLE IF NOT EXISTS `app_state` (
  `id` VARCHAR(40) NOT NULL PRIMARY KEY,
  `payload` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(190) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

$stateStmt = db()->prepare('SELECT payload FROM app_state WHERE id = ? LIMIT 1');
$stateStmt->execute(['main']);
$row = $stateStmt->fetch();
$state = $row ? json_decode($row['payload'], true) : [];
if (is_array($state) && isset($state['profiles']) && is_array($state['profiles']) && isset($state['profiles'][$u['id']]) && is_array($state['profiles'][$u['id']])) {
    $state['profiles'][$u['id']]['avatar'] = $avatar;
    $payload = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    if ($payload !== false) {
        $save = db()->prepare(
            'INSERT INTO app_state (id, payload, updated_by) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_by = VALUES(updated_by)'
        );
        $save->execute(['main', $payload, $u['email'] ?? $u['name'] ?? '']);
    }
}

json_ok(['ok' => true, 'avatar' => $avatar]);
