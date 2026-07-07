# Conecta Desk — Deploy no cPanel (Hostgator) em `conectadesk.cloud`

Você comprou o domínio **conectadesk.cloud** e já apontou ele para o seu cPanel da Hostgator. O Conecta Desk vai rodar **na raiz** do domínio: **https://conectadesk.cloud/**.

> ⚡ Tudo já está configurado para a raiz. Você só vai: **buildar → criar banco → ajustar config.php → subir arquivos → testar**.

---

## ✅ Checklist rápido

1. [ ] Confirmar que o domínio `conectadesk.cloud` está apontando para uma pasta no cPanel (Document Root)
2. [ ] Build local (`npm run build`)
3. [ ] Criar banco MySQL no cPanel
4. [ ] Rodar `schema.sql` no phpMyAdmin
5. [ ] Renomear `config.example.php` → `config.php` e preencher
6. [ ] Subir o conteúdo de `dist/` para o Document Root do domínio
7. [ ] Acessar https://conectadesk.cloud/ e logar

---

## 0) Confirmar o Document Root do domínio

No cPanel → **Domains** (ou **Domínios**) → procure `conectadesk.cloud` → veja a coluna **Document Root**.

Pode ser uma destas opções:
- `public_html/` (se for o domínio principal da conta)
- `public_html/conectadesk.cloud/` (se foi adicionado como Addon Domain)
- `public_html/conectadesk/` ou similar

**Anote esse caminho.** É lá que vamos jogar o conteúdo do `dist/`.

> Daqui em diante, vou chamar essa pasta de **`<DOCROOT>`**. Só substitua mentalmente pelo caminho real do seu domínio.

---

## 1) Buildar localmente

Na pasta do projeto (no seu PC):

```bash
npm install
npm run build
```

Vai gerar uma pasta `dist/` com:

```
dist/
├── index.html
├── .htaccess               ← SPA fallback + força HTTPS
├── assets/                 ← JS, CSS, imagens compiladas
└── api/                    ← Backend PHP
    ├── .htaccess
    ├── _bootstrap.php
    ├── config.example.php  ← você renomeia p/ config.php
    ├── login.php
    ├── me.php
    ├── change_password.php
    ├── avatar.php
    ├── admin_reset_password.php
    └── schema.sql
```

> O `vite.config.ts` já está com `base: "/"`. O app vai rodar na raiz do domínio.

---

## 2) Criar o banco no cPanel

1. cPanel → **MySQL® Databases** (ou **Bancos de Dados MySQL**)
2. **Create New Database**: ex.: `cnctdesk_app` → guarde o **nome completo com prefixo**
3. **MySQL Users → Add New User**: ex.: `cnctdesk_admin` com senha forte → guarde
4. **Add User to Database**: associe o usuário ao banco com **ALL PRIVILEGES**
5. cPanel → **phpMyAdmin** → selecione o banco criado → aba **SQL** → cole **todo o conteúdo de `dist/api/schema.sql`** → **Go/Executar**

Isso cria a tabela `users` e o admin padrão:
- **Email:** `admin@suporte.host`
- **Senha:** `admin123`

> Quer trocar o email do admin já no schema? Antes de rodar, edite na linha do `INSERT INTO users` para `admin@conectadesk.cloud` (ou o que preferir). Você também pode trocar depois logando e indo em **Minha Conta**.

---

## 3) Configurar a API (`config.php`)

No seu PC, dentro de `dist/api/`:

1. Renomeie `config.example.php` → `config.php`
2. Abra e preencha:

```php
'db' => [
    'host'    => 'localhost',
    'name'    => 'cnctdesk_app',     // o nome completo do banco do passo 2
    'user'    => 'cnctdesk_admin',
    'pass'    => 'SUA_SENHA_FORTE_DO_MYSQL',
    'charset' => 'utf8mb4',
],
'jwt_secret' => 'COLE_AQUI_UMA_STRING_LONGA_E_ALEATORIA_60+_CHARS',
```

> Para gerar o `jwt_secret`: qualquer gerador de senha de ~60 caracteres (ex.: https://1password.com/password-generator).

---

## 4) Subir para o cPanel

### Opção A — via File Manager (mais simples)

1. No seu PC: **compacte a pasta `dist/` em `dist.zip`**.
2. cPanel → **File Manager** → entre em **`<DOCROOT>`** (a pasta que você anotou no passo 0).
3. Se já tiver algum arquivo lá (ex.: um `index.html` padrão do cPanel), apague.
4. Botão **Upload** → envie `dist.zip`.
5. Volte ao File Manager, clique direito em `dist.zip` → **Extract**.
6. Se a extração criar uma subpasta `dist/` dentro: entre nela, selecione tudo (Ctrl+A) → **Move** → caminho **`<DOCROOT>`** → confirme. Apague a pasta `dist` vazia e o `dist.zip`.
7. **Importante:** no canto superior direito do File Manager → **Settings** → marque **Show Hidden Files (dotfiles)** → confirme que o `.htaccess` está em `<DOCROOT>/.htaccess` E em `<DOCROOT>/api/.htaccess`.

### Opção B — via FTP (FileZilla)

1. Conecte com o host FTP do seu cPanel, usuário e senha.
2. Navegue até **`<DOCROOT>`**.
3. Faça upload do **conteúdo de `dist/`** (não a pasta `dist` em si — apenas o que tem dentro).
4. Confirme que o `.htaccess` foi enviado (no FileZilla: **Servidor → Forçar exibição de arquivos ocultos**).

### Estrutura final esperada no servidor

```
<DOCROOT>/
├── index.html
├── .htaccess
├── assets/
└── api/
    ├── .htaccess
    ├── _bootstrap.php
    ├── config.php               ← seu arquivo real (NÃO o .example)
    ├── login.php
    ├── me.php
    ├── change_password.php
    ├── avatar.php
    ├── admin_reset_password.php
    └── schema.sql
```

---

## 5) SSL (HTTPS)

A Hostgator emite certificado SSL gratuito (AutoSSL) para domínios apontados ao cPanel. Geralmente fica pronto em algumas horas após o domínio resolver.

- cPanel → **SSL/TLS Status** → marque `conectadesk.cloud` e `www.conectadesk.cloud` → **Run AutoSSL**.
- O `.htaccess` já força redirect HTTP → HTTPS automaticamente, então depois que o SSL ativar, todo acesso vai ficar seguro sozinho.

---

## 6) Testar

1. Acesse **https://conectadesk.cloud/**
2. Login:
   - **Email:** `admin@suporte.host`
   - **Senha:** `admin123`
3. Após logar, vá em **Minha Conta** (no menu lateral) → **Alterar senha** → defina uma senha forte. É gravada com `password_hash(BCRYPT)` direto no MySQL.
4. Suba uma foto em **Minha Conta** → **Trocar foto**. Aparece na sidebar, técnicos, ranking, etc.

---

## 🔐 Como funciona o login e a troca de senha

| Endpoint | O que faz |
|---|---|
| `https://conectadesk.cloud/api/login.php` | Recebe email+senha, valida com `password_verify` contra `users.password_hash`, devolve JWT |
| `https://conectadesk.cloud/api/change_password.php` | Pede senha atual + nova; grava o novo hash no MySQL |
| `https://conectadesk.cloud/api/avatar.php` | Salva a foto base64 em `users.avatar` (LONGTEXT) |
| `https://conectadesk.cloud/api/me.php` | Valida o JWT e devolve dados do usuário logado |

Todas as alterações refletem **direto no banco do cPanel** — não ficam só no navegador.

---

## 🛠️ Atualizar o app depois (deploy de uma nova versão)

Quando fizer mudanças e quiser publicar:

```bash
npm run build
```

Suba o conteúdo de `dist/` por cima de `<DOCROOT>` (sobrescrever).

⚠️ **NÃO suba o `dist/api/config.example.php` por cima do seu `config.php`**. Antes de extrair o zip, faça backup do `config.php` (baixe ele) ou exclua o `config.example.php` do zip antes de enviar.

---

## 🐛 Troubleshooting

**404 ao recarregar página interna (ex.: `/dashboard`)**
→ O `.htaccess` não foi enviado. Habilite "Show Hidden Files" no File Manager e confirme que ele está em `<DOCROOT>/.htaccess`.

**Tela branca ao acessar `/`**
→ Confirme que `vite.config.ts` tem `APP_BASE = "/"` e rode `npm run build` de novo.

**Erro de "Mixed Content" ou cadeado quebrado**
→ SSL ainda não foi emitido. Vá em **SSL/TLS Status** no cPanel e rode AutoSSL. Pode levar algumas horas após o DNS apontar.

**"Falha ao conectar no banco"**
→ Revise `api/config.php`: nome do banco, usuário, senha. No cPanel o nome vem com prefixo (ex.: `cnctdesk_app`).

**"Credenciais inválidas" mesmo com senha certa**
→ O hash não bateu. No phpMyAdmin, rode:
```sql
UPDATE users
SET password_hash = '$2y$10$kwkaGftcJAXuC3fdsQr/9OkunVkI8hzI6qZcTC52Nu3K6f93ob7ui'
WHERE email = 'admin@suporte.host';
```
Esse hash corresponde a `admin123`.

**"Sessão expirada"**
→ JWT vale 7 dias. Faça login de novo. Para mudar, edite `jwt_ttl` em `config.php`.

**Página da Hostgator aparece em vez do app**
→ Significa que o domínio ainda não está apontando pro `<DOCROOT>` certo, ou tem um `index.html`/`index.php` padrão na frente. Apague qualquer `index.html`/`index.php` da Hostgator no `<DOCROOT>` antes de subir o `dist/`.

---

## 📦 Reset rápido da senha do admin

Se esquecer a senha, no phpMyAdmin:

```sql
UPDATE users
SET password_hash = '$2y$10$kwkaGftcJAXuC3fdsQr/9OkunVkI8hzI6qZcTC52Nu3K6f93ob7ui'
WHERE email = 'admin@suporte.host';
```

(volta a ser `admin123`).

---

## Próximos passos opcionais

Hoje **autenticação, foto e troca de senha** vivem no MySQL. O resto (técnicos, feedbacks, importações Jira, ranking, peças, pontos extras) ainda fica no `localStorage` do navegador. Quando quiser migrar tudo:

1. Descomente as tabelas extras em `schema.sql`
2. Crie endpoints PHP correspondentes (`feedbacks.php`, `extra_points.php` etc.)
3. Refatore `src/contexts/DataContext.tsx` para chamar `api.*` em vez de `localStorage`

A estrutura de `src/services/api.ts` já está preparada.
