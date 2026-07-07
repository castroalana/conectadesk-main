<?php
// /api/state.php
// Snapshot global do estado do app (DataContext) em JSON.
// GET  → retorna { state: {...}, updatedAt: "..." } (ou state=null se nunca salvo)
// POST → grava { state: {...} } (autenticado; só admin/gerente/rh podem escrever)
require __DIR__ . '/_bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Garante a tabela (idempotente — funciona mesmo se o usuário esqueceu o SQL)
db()->exec("CREATE TABLE IF NOT EXISTS `app_state` (
  `id` VARCHAR(40) NOT NULL PRIMARY KEY,
  `payload` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(190) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

if ($method === 'GET') {
    // Leitura aberta a qualquer usuário autenticado
    current_user();
    $stmt = db()->prepare('SELECT payload, updated_at, updated_by FROM app_state WHERE id = ? LIMIT 1');
    $stmt->execute(['main']);
    $row = $stmt->fetch();
    if (!$row) json_ok(['state' => null, 'updatedAt' => null, 'updatedBy' => null]);
    $state = json_decode($row['payload'], true);
    if (is_array($state) && isset($state['profiles']) && is_array($state['profiles'])) {
        $avatars = db()->query('SELECT id, avatar FROM users WHERE status = "ativo"')->fetchAll();
        foreach ($avatars as $avatarRow) {
            $id = $avatarRow['id'] ?? '';
            if ($id !== '' && isset($state['profiles'][$id]) && is_array($state['profiles'][$id])) {
                $state['profiles'][$id]['avatar'] = $avatarRow['avatar'] ?? '';
            }
        }
    }
    json_ok([
        'state' => $state,
        'updatedAt' => $row['updated_at'],
        'updatedBy' => $row['updated_by'],
    ]);
}

if ($method === 'POST') {
    // Escrita do snapshot global: apenas perfis administrativos.
    // Técnicos salvam pedidos de ponto extra pelo endpoint dedicado, sem poder
    // sobrescrever ou limpar o restante dos dados.
    $u = require_role(['admin', 'gerente', 'rh']);
    $body = read_json();
    if (!isset($body['state']) || !is_array($body['state'])) {
        json_error('Campo "state" (objeto) é obrigatório.', 422);
    }
    $payload = json_encode($body['state'], JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    if ($payload === false) json_error('Falha ao serializar estado.', 500);

    $stmt = db()->prepare(
        'INSERT INTO app_state (id, payload, updated_by) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_by = VALUES(updated_by)'
    );
    $stmt->execute(['main', $payload, $u['email'] ?? $u['name'] ?? '']);
    json_ok(['ok' => true, 'bytes' => strlen($payload)]);
}

json_error('Método não permitido', 405);
