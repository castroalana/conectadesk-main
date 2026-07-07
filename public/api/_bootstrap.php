<?php
// /conectadesk/api/_bootstrap.php
// Funções comuns: PDO, CORS, JSON IO, JWT simples, autenticação.

declare(strict_types=1);
ini_set('display_errors', '0');
error_reporting(E_ALL);

// -- carrega config (tenta config.php; se não existir, falha controladamente) --
$configPath = __DIR__ . '/config.php';
if (!file_exists($configPath)) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['message' => 'config.php ausente. Copie config.example.php para config.php e preencha.']);
    exit;
}
$CONFIG = require $configPath;

// -- CORS / Headers --
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (!empty($CONFIG['cors_origin'])) {
    if ($origin === $CONFIG['cors_origin']) {
        header("Access-Control-Allow-Origin: $origin");
    }
} else {
    // same-origin: ecoa Origin se vier
    if ($origin) header("Access-Control-Allow-Origin: $origin");
}
header('Vary: Origin');
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

// -- PDO --
function db(): PDO {
    static $pdo = null;
    global $CONFIG;
    if ($pdo) return $pdo;
    $d = $CONFIG['db'];
    $dsn = "mysql:host={$d['host']};dbname={$d['name']};charset={$d['charset']}";
    try {
        $pdo = new PDO($dsn, $d['user'], $d['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (Throwable $e) {
        json_error('Falha ao conectar no banco: ' . $e->getMessage(), 500);
    }
    return $pdo;
}

// -- IO helpers --
function read_json(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}
function json_ok($data = ['ok' => true], int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function json_error(string $message, int $code = 400): void {
    http_response_code($code);
    echo json_encode(['message' => $message]);
    exit;
}
function require_method(string $method): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) json_error('Método não permitido', 405);
}

// -- JWT simples (HS256) --
function b64url(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64url_decode(string $s): string { return base64_decode(strtr($s, '-_', '+/')); }
function jwt_sign(array $payload): string {
    global $CONFIG;
    $header  = b64url(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload['iat'] = time();
    $payload['exp'] = time() + (int)$CONFIG['jwt_ttl'];
    $body    = b64url(json_encode($payload));
    $sig     = b64url(hash_hmac('sha256', "$header.$body", $CONFIG['jwt_secret'], true));
    return "$header.$body.$sig";
}
function jwt_verify(string $token): ?array {
    global $CONFIG;
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$h, $p, $s] = $parts;
    $expected = b64url(hash_hmac('sha256', "$h.$p", $CONFIG['jwt_secret'], true));
    if (!hash_equals($expected, $s)) return null;
    $payload = json_decode(b64url_decode($p), true);
    if (!is_array($payload)) return null;
    if (($payload['exp'] ?? 0) < time()) return null;
    return $payload;
}
function current_user(): array {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['Authorization'] ?? '');
    if (!$h && function_exists('getallheaders')) {
        $hs = getallheaders();
        $h = $hs['Authorization'] ?? ($hs['authorization'] ?? '');
    }
    if (!preg_match('/Bearer\s+(.+)/i', $h, $m)) json_error('Não autenticado', 401);
    $payload = jwt_verify(trim($m[1]));
    if (!$payload) json_error('Sessão expirada', 401);
    $user = db()->prepare('SELECT id, name, email, role, avatar FROM users WHERE id = ? AND status = "ativo" LIMIT 1');
    $user->execute([$payload['sub']]);
    $u = $user->fetch();
    if (!$u) json_error('Usuário inválido', 401);
    return $u;
}

function audit_is_master(?array $u): bool {
    $email = strtolower(trim((string)($u['email'] ?? '')));
    return $email === 'admin@conectadesk.com';
}
function require_role(array $roles): array {
    $u = current_user();
    if (!in_array($u['role'], $roles, true)) json_error('Sem permissão', 403);
    return $u;
}
