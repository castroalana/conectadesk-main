<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');

$u = current_user();
$in = read_json();

$technicianId = trim((string)($in['technicianId'] ?? ''));
$technicianName = trim((string)($in['technicianName'] ?? ''));
$summary = trim((string)($in['summary'] ?? ''));
$clientName = trim((string)($in['clientName'] ?? ''));
$clientPhone = trim((string)($in['clientPhone'] ?? ''));
$serviceDate = trim((string)($in['serviceDate'] ?? ''));
$protocol = trim((string)($in['protocol'] ?? ''));
$originDepartmentIn = strtolower(trim((string)($in['originDepartment'] ?? '')));
$allowedOrigins = ['onboarding', 'comercial', 'suporte_tecnico', 'adm', 'atendimento', 'gestores'];
$originDepartment = in_array($originDepartmentIn, $allowedOrigins, true) ? $originDepartmentIn : '';
$originRequester = trim((string)($in['originRequester'] ?? ''));

$kindIn = strtolower(trim((string)($in['kind'] ?? 'ponto_extra')));
$kind = $kindIn === 'atendimento_transferido' ? 'atendimento_transferido' : 'ponto_extra';

if ($u['role'] === 'tecnico' && $technicianId !== $u['id']) {
    json_error('Técnico só pode solicitar pontos para o próprio perfil.', 403);
}

if ($kind === 'atendimento_transferido') {
    if ($technicianId === '' || $protocol === '' || $serviceDate === '') {
        json_error('Atendimento transferido: técnico, protocolo e data são obrigatórios.', 422);
    }
} else {
    if ($technicianId === '' || $summary === '' || $clientName === '' || $serviceDate === '' || $protocol === '') {
        json_error('Preencha técnico, cliente, data, protocolo e resumo.', 422);
    }
}

if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $serviceDate)) {
    json_error('Data do atendimento inválida.', 422);
}

$serviceMonth = substr($serviceDate, 0, 7);
$request = [
    'id' => trim((string)($in['id'] ?? '')) ?: bin2hex(random_bytes(8)),
    'technicianId' => $technicianId,
    'technicianName' => $technicianName ?: ($u['name'] ?? 'Técnico'),
    'summary' => $summary,
    'clientName' => $clientName,
    'clientPhone' => $clientPhone,
    'serviceDate' => $serviceDate,
    'serviceMonth' => $serviceMonth,
    'protocol' => $protocol,
    'originDepartment' => $originDepartment,
    'originRequester' => $originRequester,
    'points' => $kind === 'atendimento_transferido' ? 1 : 0,
    'status' => 'pendente',
    'createdAt' => date(DATE_ATOM),
    'kind' => $kind,
];

db()->exec("CREATE TABLE IF NOT EXISTS `app_state` (
  `id` VARCHAR(40) NOT NULL PRIMARY KEY,
  `payload` LONGTEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(190) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

$stmt = db()->prepare('SELECT payload FROM app_state WHERE id = ? LIMIT 1');
$stmt->execute(['main']);
$row = $stmt->fetch();
$state = $row ? json_decode($row['payload'], true) : [];
if (!is_array($state)) $state = [];
if (!isset($state['extraPointRequests']) || !is_array($state['extraPointRequests'])) {
    $state['extraPointRequests'] = [];
}

$exists = false;
foreach ($state['extraPointRequests'] as $idx => $existing) {
    if (is_array($existing) && ($existing['id'] ?? '') === $request['id']) {
        $state['extraPointRequests'][$idx] = $request;
        $exists = true;
        break;
    }
}
if (!$exists) array_unshift($state['extraPointRequests'], $request);

$payload = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
if ($payload === false) json_error('Falha ao serializar estado.', 500);

$save = db()->prepare(
    'INSERT INTO app_state (id, payload, updated_by) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_by = VALUES(updated_by)'
);
$save->execute(['main', $payload, $u['email'] ?? $u['name'] ?? '']);

json_ok(['ok' => true, 'request' => $request]);
