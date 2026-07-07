<?php
// Helpers de auditoria do Conecta Desk. Este arquivo pressupoe que _bootstrap.php
// ja foi carregado.

if (!function_exists('audit_is_master')) {
    function audit_is_master(?array $u): bool {
        $email = strtolower(trim((string)($u['email'] ?? '')));
        return $email === 'admin@conectadesk.com';
    }
}

function audit_client_ip(): string {
    foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR'] as $key) {
        $value = trim((string)($_SERVER[$key] ?? ''));
        if ($value === '') continue;
        if ($key === 'HTTP_X_FORWARDED_FOR') {
            $parts = explode(',', $value);
            return trim((string)($parts[0] ?? ''));
        }
        return $value;
    }
    return '';
}

function audit_ensure_table(): void {
    db()->exec("CREATE TABLE IF NOT EXISTS `audit_logs` (
      `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      `user_id` VARCHAR(80) NULL,
      `user_name` VARCHAR(190) NULL,
      `user_email` VARCHAR(190) NULL,
      `user_role` VARCHAR(40) NULL,
      `action` VARCHAR(80) NOT NULL,
      `session_id` VARCHAR(120) NULL,
      `page` VARCHAR(255) NULL,
      `metadata` LONGTEXT NULL,
      `ip` VARCHAR(80) NULL,
      `user_agent` TEXT NULL,
      INDEX `idx_audit_created` (`created_at`),
      INDEX `idx_audit_user_email` (`user_email`),
      INDEX `idx_audit_action` (`action`),
      INDEX `idx_audit_session` (`session_id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function audit_insert(?array $u, string $action, array $metadata = [], ?string $sessionId = null, ?string $page = null): void {
    try {
        $action = trim($action);
        if ($action === '') return;
        audit_ensure_table();
        $payload = json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
        if ($payload === false) $payload = '{}';
        $stmt = db()->prepare(
            'INSERT INTO audit_logs
              (user_id, user_name, user_email, user_role, action, session_id, page, metadata, ip, user_agent)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $u['id'] ?? null,
            $u['name'] ?? null,
            $u['email'] ?? null,
            $u['role'] ?? null,
            substr($action, 0, 80),
            $sessionId ? substr($sessionId, 0, 120) : null,
            $page ? substr($page, 0, 255) : null,
            $payload,
            substr(audit_client_ip(), 0, 80),
            $_SERVER['HTTP_USER_AGENT'] ?? '',
        ]);
    } catch (Throwable $e) {
        // Auditoria nunca deve impedir login, importacao ou uso normal do app.
    }
}

function audit_decode_metadata(?string $metadata): array {
    if (!$metadata) return [];
    $decoded = json_decode($metadata, true);
    return is_array($decoded) ? $decoded : [];
}

function audit_public_row(array $row): array {
    return [
        'id' => (string)($row['id'] ?? ''),
        'createdAt' => date(DATE_ATOM, strtotime((string)($row['created_at'] ?? 'now'))),
        'userId' => (string)($row['user_id'] ?? ''),
        'userName' => (string)($row['user_name'] ?? ''),
        'userEmail' => (string)($row['user_email'] ?? ''),
        'userRole' => (string)($row['user_role'] ?? ''),
        'action' => (string)($row['action'] ?? ''),
        'sessionId' => (string)($row['session_id'] ?? ''),
        'page' => (string)($row['page'] ?? ''),
        'metadata' => audit_decode_metadata($row['metadata'] ?? ''),
        'ip' => (string)($row['ip'] ?? ''),
        'userAgent' => (string)($row['user_agent'] ?? ''),
    ];
}
