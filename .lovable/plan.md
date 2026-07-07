
## Diagnóstico do problema

Hoje o `DataProvider` carrega o snapshot do servidor **uma única vez quando a página é aberta**. Como na primeira abertura não há token (você está na tela de login), ele marca `hasLoadedRemote = true` e nunca mais busca do servidor. Depois você loga e edita dados → salva certinho no banco. Mas ao **deslogar e logar de novo**, o React não remonta o `DataProvider`, então ele continua mostrando o estado em memória/localStorage do usuário anterior, sem rebuscar do banco.

Por isso na aba anônima (página totalmente nova) você vê os dados, mas após logout/login na mesma aba os dados “somem” — na verdade está mostrando lixo do localStorage do navegador.

Outro ponto: técnicos importados hoje só têm login no modo offline (localStorage). Em produção o login passa pelo PHP, que não conhece esses técnicos.

## O que vou fazer

### 1. Persistência do snapshot (prioridade)
- `DataContext` passa a recarregar o snapshot do servidor sempre que o **token muda** (login/logout), não só no mount.
- No logout: limpar `ppst_data` do localStorage e resetar o estado em memória, evitando vazar dados entre usuários no mesmo navegador.
- Travar o auto-save até o snapshot remoto ter sido carregado, para nunca sobrescrever o servidor com `{}` vazio.

### 2. Técnicos como usuários reais no banco
Quando um técnico é criado (manual ou via importação), o backend precisa criar um usuário real na tabela `users` com `role = 'tecnico'`, para que ele possa logar pelo PHP.

- Novo endpoint **`/api/technicians_upsert.php`** (admin/gerente/rh): recebe lista de técnicos `{id, name, email, password, ...}` e faz `INSERT ... ON DUPLICATE KEY UPDATE` na tabela `users`. Senha é hasheada com `password_hash`.
- Novo endpoint **`/api/technicians_delete.php`** (somente **admin**): apaga usuário do banco.
- No frontend, `addTechnician` / `createTechnicianManual` / importação chamam `technicians_upsert` em background quando online. Email padrão se não vier: `primeironome@conectadesk.local`, senha padrão: `tecnico123` (técnico troca depois em “Conta e Foto”).
- O login PHP já valida pela tabela `users` — então técnicos passam a logar normalmente em produção.

### 3. Exclusão restrita a admin
- Botão de excluir técnico/dados continua visível só para `admin` no frontend (já é assim em várias telas — vou auditar e garantir).
- No backend, `technicians_delete.php` exige `role = admin`. O `state.php` POST continua exigindo admin/gerente/rh para escrever.

### 4. SQL de upgrade (rodar no phpMyAdmin)
Apenas garantir que `users.email` aceita o formato `@conectadesk.local` (já aceita, é só VARCHAR). Não há mudança de schema obrigatória — `app_state` é criada sozinha.

## Detalhes técnicos

**Arquivos editados:**
- `src/contexts/DataContext.tsx` — refazer o `useEffect` de carregamento para reagir a mudança de token; resetar estado no logout.
- `src/contexts/AuthContext.tsx` — disparar evento/flag de “token changed” após login e logout.
- `src/services/api.ts` — métodos `upsertTechnicians(list)` e `deleteTechnicianUser(id)`.
- `public/api/technicians_upsert.php` (novo).
- `public/api/technicians_delete.php` (novo).

**Fluxo após o fix:**
1. Admin loga → `DataContext` busca snapshot do banco → exibe dados.
2. Admin importa planilha de técnicos → frontend salva no estado (snapshot vai pro banco) **e** chama `technicians_upsert` para criar os usuários PHP.
3. Admin desloga. Estado local é limpo.
4. Técnico loga com `primeironome@conectadesk.local` / `tecnico123` → PHP valida na tabela `users` → DataContext carrega snapshot e exibe só o que ele pode ver.
5. Outro admin loga em outra máquina → vê os mesmos dados (vêm do banco).

**Deploy:** rebuild + subir `dist/` e os 2 PHPs novos no cPanel. Não precisa rodar SQL.
