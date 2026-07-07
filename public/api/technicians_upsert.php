<?php
// /api/technicians_upsert.php
// Cria/atualiza usuários reais (role=tecnico) para os técnicos do app.
// POST { technicians: [{ id, name, email?, password?, avatar?, cargo?, level?, careerTrack?, status? }, ...] }
// Apenas admin/gerente/rh.
require __DIR__ . '/_bootstrap.php';
require_method('POST');

$u = require_role(['admin', 'gerente', 'rh']);
$body = read_json();
$list = $body['technicians'] ?? null;
if (!is_array($list)) json_error('Campo "technicians" (array) é obrigatório.', 422);

$pdo = db();
$created = 0; $updated = 0; $skipped = 0; $errors = [];

$slug = function (string $name): string {
    $s = strtolower(trim($name));
    // remove acentos
    if (function_exists('iconv')) {
        $s = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s;
    }
    $s = preg_replace('/[^a-z0-9]+/', '', $s) ?? $s;
    return $s ?: 'tecnico';
};

$stmtIns = $pdo->prepare(
    'INSERT INTO users (id, name, email, password_hash, role, avatar, cargo, level, career_track, status)
     VALUES (:id, :name, :email, :pwd, "tecnico", :avatar, :cargo, :level, :ct, :status)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       avatar = COALESCE(VALUES(avatar), avatar),
       cargo = COALESCE(VALUES(cargo), cargo),
       level = COALESCE(VALUES(level), level),
       career_track = COALESCE(VALUES(career_track), career_track),
       status = VALUES(status)'
);

foreach ($list as $t) {
    if (!is_array($t)) { $skipped++; continue; }
    $id = (string)($t['id'] ?? '');
    $name = trim((string)($t['name'] ?? ''));
    if ($id === '' || $name === '') { $skipped++; continue; }

    $first = explode(' ', $name)[0] ?? 'tecnico';
    $emailIn = trim((string)($t['email'] ?? ''));
    $email = $emailIn !== '' ? strtolower($emailIn) : ($slug($first) . '@conectadesk.local');
    $passwordPlain = (string)($t['password'] ?? '');
    $hash = $passwordPlain !== '' ? password_hash($passwordPlain, PASSWORD_BCRYPT) : password_hash('tecnico123', PASSWORD_BCRYPT);

    try {
        // Existe pelo id?
        $exists = $pdo->prepare('SELECT id, email FROM users WHERE id = ? LIMIT 1');
        $exists->execute([$id]);
        $row = $exists->fetch();

        if ($row) {
            // Atualiza preservando senha se nenhuma nova foi enviada
            $set = ['name = :name', 'status = :status'];
            $params = [':name' => $name, ':status' => (string)($t['status'] ?? 'ativo'), ':id' => $id];
            if ($passwordPlain !== '') { $set[] = 'password_hash = :pwd'; $params[':pwd'] = $hash; }
            if (isset($t['avatar'])) { $set[] = 'avatar = :avatar'; $params[':avatar'] = $t['avatar']; }
            if (isset($t['cargo'])) { $set[] = 'cargo = :cargo'; $params[':cargo'] = $t['cargo']; }
            if (isset($t['level'])) { $set[] = 'level = :level'; $params[':level'] = $t['level']; }
            if (isset($t['careerTrack'])) { $set[] = 'career_track = :ct'; $params[':ct'] = $t['careerTrack']; }
            // Se email mudou e não conflita, atualiza
            if ($emailIn !== '' && strtolower($emailIn) !== strtolower($row['email'])) {
                $chk = $pdo->prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1');
                $chk->execute([$email, $id]);
                if (!$chk->fetch()) { $set[] = 'email = :email'; $params[':email'] = $email; }
            }
            $sql = 'UPDATE users SET ' . implode(', ', $set) . ' WHERE id = :id';
            $pdo->prepare($sql)->execute($params);
            $updated++;
        } else {
            // Garante email único — se colidir, anexa sufixo
            $finalEmail = $email;
            $i = 1;
            while (true) {
                $chk = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
                $chk->execute([$finalEmail]);
                if (!$chk->fetch()) break;
                $finalEmail = preg_replace('/@/', $i . '@', $email, 1);
                $i++;
                if ($i > 50) break;
            }
            $stmtIns->execute([
                ':id' => $id,
                ':name' => $name,
                ':email' => $finalEmail,
                ':pwd' => $hash,
                ':avatar' => $t['avatar'] ?? null,
                ':cargo' => $t['cargo'] ?? 'Técnico de Suporte',
                ':level' => $t['level'] ?? 'junior',
                ':ct' => $t['careerTrack'] ?? null,
                ':status' => (string)($t['status'] ?? 'ativo'),
            ]);
            $created++;
        }
    } catch (Throwable $e) {
        $errors[] = ['id' => $id, 'error' => $e->getMessage()];
    }
}

json_ok(['ok' => true, 'created' => $created, 'updated' => $updated, 'skipped' => $skipped, 'errors' => $errors]);
