<?php
// /api/config.php  (na raiz do domínio conectadesk.cloud)
// Edite SOMENTE esta seção com os dados do seu MySQL no cPanel da Hostgator.

return [
    'db' => [
        'host'     => 'localhost',
        'name'     => 'SEU_USUARIO_conectadesk',     // ex.: cnctdesk_app
        'user'     => 'SEU_USUARIO_cdadmin',         // ex.: cnctdesk_admin
        'pass'     => 'SUA_SENHA_FORTE',
        'charset'  => 'utf8mb4',
    ],

    // Chave secreta para assinar os tokens. TROQUE por uma string longa e aleatória (60+ chars).
    'jwt_secret' => 'troque-isto-por-uma-string-longa-aleatoria-min-60-chars',
    'jwt_ttl'    => 60 * 60 * 24 * 7, // 7 dias

    // Origem permitida no CORS. Same-origin (frontend e API no mesmo domínio): deixe ''.
    'cors_origin' => '',
];
