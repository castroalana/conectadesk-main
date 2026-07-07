<?php
require __DIR__ . '/_bootstrap.php';
require_method('POST');

$u = current_user();
$in = read_json();
$action = strtolower(trim((string)($in['action'] ?? '')));

function ensure_state_table() {
    db()->exec("CREATE TABLE IF NOT EXISTS `app_state` (
      `id` VARCHAR(40) NOT NULL PRIMARY KEY,
      `payload` LONGTEXT NOT NULL,
      `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      `updated_by` VARCHAR(190) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function load_app_state(): array {
    ensure_state_table();
    $stmt = db()->prepare('SELECT payload FROM app_state WHERE id = ? LIMIT 1');
    $stmt->execute(['main']);
    $row = $stmt->fetch();
    $state = $row ? json_decode($row['payload'], true) : [];
    if (!is_array($state)) $state = [];
    if (!isset($state['priorityTickets']) || !is_array($state['priorityTickets'])) $state['priorityTickets'] = [];
    if (!isset($state['extraPointRequests']) || !is_array($state['extraPointRequests'])) $state['extraPointRequests'] = [];
    return $state;
}

function save_app_state(array $state, array $u): void {
    $payload = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    if ($payload === false) json_error('Falha ao serializar estado.', 500);
    $save = db()->prepare(
        'INSERT INTO app_state (id, payload, updated_by) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE payload = VALUES(payload), updated_by = VALUES(updated_by)'
    );
    $save->execute(['main', $payload, $u['email'] ?? $u['name'] ?? '']);
}

function find_ticket_index(array $state, string $id): int {
    foreach ($state['priorityTickets'] as $idx => $ticket) {
        if (is_array($ticket) && ($ticket['id'] ?? '') === $id) return $idx;
    }
    return -1;
}

function require_reviewer(array $u): void {
    if (!in_array($u['role'] ?? '', ['admin', 'gerente', 'rh'], true)) {
        json_error('Sem permissão para gerenciar chamados prioritários.', 403);
    }
}

function assert_own_ticket(array $ticket, array $u): void {
    if (($u['role'] ?? '') === 'tecnico' && ($ticket['technicianId'] ?? '') !== ($u['id'] ?? '')) {
        json_error('Técnico só pode atualizar chamados atribuídos ao próprio perfil.', 403);
    }
}

function is_reviewer(array $u): bool {
    return in_array($u['role'] ?? '', ['admin', 'gerente', 'rh'], true);
}

function normalize_priority_status(string $status): string {
    $allowed = [
        'nao_iniciado', 'iniciado', 'pendente', 'sem_retorno', 'concluido', 'reagendado', 'cancelado',
        'novo', 'em_atendimento', 'resolvido', 'finalizado',
    ];
    return in_array(trim($status), $allowed, true) ? trim($status) : 'pendente';
}

function normalize_demand_origin($origin): string {
    $origin = strtolower(trim((string)$origin));
    $allowed = ['onboarding', 'comercial', 'suporte_tecnico', 'adm', 'atendimento', 'gestores'];
    return in_array($origin, $allowed, true) ? $origin : '';
}

$state = load_app_state();
$now = date(DATE_ATOM);

if ($action === 'create') {
    require_reviewer($u);
    $ticket = $in['ticket'] ?? [];
    if (!is_array($ticket)) json_error('Chamado inválido.', 422);

    $technicianId = trim((string)($ticket['technicianId'] ?? ''));
    $technicianName = trim((string)($ticket['technicianName'] ?? ''));
    $clientName = trim((string)($ticket['clientName'] ?? ''));
    $description = trim((string)($ticket['description'] ?? ''));
    $originDepartment = normalize_demand_origin($ticket['originDepartment'] ?? '');
    $originRequester = trim((string)($ticket['originRequester'] ?? ''));
    if ($technicianId === '' || $technicianName === '' || $clientName === '' || $description === '') {
        json_error('Técnico, cliente e descrição são obrigatórios.', 422);
    }

    $created = [
        'id' => trim((string)($ticket['id'] ?? '')) ?: bin2hex(random_bytes(8)),
        'technicianId' => $technicianId,
        'technicianName' => $technicianName,
        'clientName' => $clientName,
        'clientPhone' => trim((string)($ticket['clientPhone'] ?? '')),
        'description' => $description,
        'originDepartment' => $originDepartment,
        'originRequester' => $originRequester,
        'status' => 'nao_iniciado',
        'createdAt' => $now,
        'createdBy' => trim((string)($ticket['createdBy'] ?? ($u['name'] ?? $u['email'] ?? 'Gestor'))),
        'assignedAt' => $now,
        'updatedAt' => $now,
    ];
    array_unshift($state['priorityTickets'], $created);
    save_app_state($state, $u);
    json_ok(['ok' => true, 'ticket' => $created]);
}

$id = trim((string)($in['id'] ?? ''));
if ($id === '') json_error('ID do chamado é obrigatório.', 422);
$idx = find_ticket_index($state, $id);
if ($idx < 0) json_error('Chamado prioritário não encontrado.', 404);
$ticket = $state['priorityTickets'][$idx];
if (!is_array($ticket)) json_error('Chamado inválido.', 422);

if ($action === 'delete') {
    require_reviewer($u);
    array_splice($state['priorityTickets'], $idx, 1);
    save_app_state($state, $u);
    json_ok(['ok' => true]);
}

if ($action === 'update') {
    $patch = $in['patch'] ?? [];
    if (!is_array($patch)) json_error('Atualização inválida.', 422);
    $reviewer = is_reviewer($u);
    if (!$reviewer) assert_own_ticket($ticket, $u);
    $allowed = $reviewer
        ? ['technicianId', 'technicianName', 'clientName', 'clientPhone', 'description', 'originDepartment', 'originRequester', 'status', 'protocol', 'technicianComment', 'serviceDate', 'rescheduledDate']
        : ['status', 'protocol', 'technicianComment', 'serviceDate', 'rescheduledDate'];
    foreach ($allowed as $key) {
        if (!array_key_exists($key, $patch)) continue;
        $value = is_string($patch[$key]) ? trim($patch[$key]) : $patch[$key];
        if ($key === 'status') $value = normalize_priority_status((string)$value);
        if ($key === 'originDepartment') $value = normalize_demand_origin($value);
        $ticket[$key] = $value;
    }
    if (($ticket['status'] ?? '') === 'iniciado' || ($ticket['status'] ?? '') === 'em_atendimento') {
        $ticket['startedAt'] = $ticket['startedAt'] ?? $now;
    }
    $ticket['updatedAt'] = $now;
    $state['priorityTickets'][$idx] = $ticket;
    save_app_state($state, $u);
    json_ok(['ok' => true, 'ticket' => $ticket]);
}

if ($action === 'acknowledge' || $action === 'start') {
    assert_own_ticket($ticket, $u);
    if ($action === 'acknowledge') {
        $ticket['acknowledgedAt'] = $ticket['acknowledgedAt'] ?? $now;
    } else {
        $ticket['status'] = 'iniciado';
        $ticket['startedAt'] = $ticket['startedAt'] ?? $now;
    }
    $ticket['updatedAt'] = $now;
    $state['priorityTickets'][$idx] = $ticket;
    save_app_state($state, $u);
    json_ok(['ok' => true, 'ticket' => $ticket]);
}

if ($action === 'complete') {
    assert_own_ticket($ticket, $u);
    $status = normalize_priority_status((string)($in['status'] ?? 'concluido'));
    if (!in_array($status, ['concluido', 'sem_retorno', 'resolvido', 'finalizado'], true)) $status = 'concluido';
    $protocol = trim((string)($in['protocol'] ?? ''));
    $comment = trim((string)($in['technicianComment'] ?? ''));
    $serviceDate = trim((string)($in['serviceDate'] ?? ''));
    if ($protocol === '' || $comment === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $serviceDate)) {
        json_error('Protocolo, relatório e data do atendimento são obrigatórios.', 422);
    }

    $requestId = trim((string)($in['requestId'] ?? '')) ?: ($ticket['extraPointRequestId'] ?? '') ?: bin2hex(random_bytes(8));
    $ticket['status'] = $status;
    $ticket['protocol'] = $protocol;
    $ticket['technicianComment'] = $comment;
    $ticket['serviceDate'] = $serviceDate;
    $ticket['completedAt'] = $now;
    $ticket['updatedAt'] = $now;
    $ticket['extraPointRequestId'] = $requestId;

    $request = [
        'id' => $requestId,
        'technicianId' => $ticket['technicianId'],
        'technicianName' => $ticket['technicianName'],
        'summary' => '[Atendimento prioritário] ' . $comment,
        'clientName' => $ticket['clientName'],
        'clientPhone' => $ticket['clientPhone'] ?? '',
        'serviceDate' => $serviceDate,
        'serviceMonth' => substr($serviceDate, 0, 7),
        'protocol' => $protocol,
        'originDepartment' => $ticket['originDepartment'] ?? '',
        'originRequester' => $ticket['originRequester'] ?? '',
        'points' => 0,
        'status' => 'pendente',
        'createdAt' => $now,
        'kind' => 'ponto_extra',
        'source' => 'priority_ticket',
        'priorityTicketId' => $id,
    ];

    $exists = false;
    foreach ($state['extraPointRequests'] as $rIdx => $existing) {
        if (is_array($existing) && ($existing['id'] ?? '') === $requestId) {
            $state['extraPointRequests'][$rIdx] = $request;
            $exists = true;
            break;
        }
    }
    if (!$exists) array_unshift($state['extraPointRequests'], $request);

    $state['priorityTickets'][$idx] = $ticket;
    save_app_state($state, $u);
    json_ok(['ok' => true, 'ticket' => $ticket, 'request' => $request]);
}

json_error('Ação inválida.', 422);
