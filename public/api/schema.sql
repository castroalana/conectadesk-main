-- ===========================================================
-- Conecta Desk — Schema MySQL para cPanel/Hostgator
-- Versão inicial. Rode no phpMyAdmin do cPanel.
-- ===========================================================

-- 1) Tabela de usuários (auth + perfil)
CREATE TABLE IF NOT EXISTS `users` (
  `id`             VARCHAR(36) NOT NULL PRIMARY KEY,
  `name`           VARCHAR(120) NOT NULL,
  `email`          VARCHAR(190) NOT NULL UNIQUE,
  `password_hash`  VARCHAR(255) NOT NULL,
  `role`           ENUM('admin','gerente','rh','tecnico') NOT NULL DEFAULT 'tecnico',
  `avatar`         LONGTEXT NULL,                 -- data URL base64 (image/jpeg)
  `cargo`          VARCHAR(120) NULL,
  `level`          ENUM('junior','pleno','senior') NULL,
  `career_track`   VARCHAR(40) NULL,
  `status`         ENUM('ativo','inativo') NOT NULL DEFAULT 'ativo',
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===========================================================
-- 2) Usuário admin padrão
-- Email:  admin@suporte.host
-- Senha:  admin123
-- O hash abaixo foi gerado com password_hash('admin123', PASSWORD_BCRYPT)
-- ===========================================================
INSERT INTO `users` (`id`, `name`, `email`, `password_hash`, `role`, `status`)
VALUES (
  'admin-001',
  'Administrador',
  'admin@suporte.host',
  '$2y$10$kwkaGftcJAXuC3fdsQr/9OkunVkI8hzI6qZcTC52Nu3K6f93ob7ui',
  'admin',
  'ativo'
)
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- Se você já rodou o schema anterior com a senha antiga ('alana123'),
-- execute este UPDATE para redefinir para 'admin123':
--   UPDATE users SET password_hash = '$2y$10$kwkaGftcJAXuC3fdsQr/9OkunVkI8hzI6qZcTC52Nu3K6f93ob7ui'
--   WHERE email = 'admin@suporte.host';
--
-- Após o primeiro login, troque a senha em "Meu Perfil → Conta e Foto".

-- ===========================================================
-- 3) (Opcional) Tabelas para futuras migrações
-- Os dados de feedback, ranking, peças e pontos extras hoje
-- vivem no localStorage do navegador. Quando quiser migrar,
-- descomente abaixo.
-- ===========================================================

-- CREATE TABLE IF NOT EXISTS `feedbacks` (
--   `id` VARCHAR(36) PRIMARY KEY,
--   `technician_id` VARCHAR(36) NOT NULL,
--   `theme` VARCHAR(190),
--   `perception` TEXT,
--   `next_step` TEXT,
--   `visibility` ENUM('publico','privado') DEFAULT 'publico',
--   `created_by` VARCHAR(120),
--   `date` DATE,
--   `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
--   FOREIGN KEY (`technician_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- CREATE TABLE IF NOT EXISTS `extra_point_requests` (
--   `id` VARCHAR(36) PRIMARY KEY,
--   `technician_id` VARCHAR(36) NOT NULL,
--   `summary` TEXT, `client_name` VARCHAR(190), `client_phone` VARCHAR(60),
--   `service_date` DATE, `service_month` CHAR(7), `protocol` VARCHAR(60),
--   `points` INT DEFAULT 0, `status` ENUM('pendente','aprovado','rejeitado') DEFAULT 'pendente',
--   `reviewed_by` VARCHAR(120), `reviewed_at` DATETIME, `reviewer_note` TEXT,
--   `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
--   FOREIGN KEY (`technician_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
