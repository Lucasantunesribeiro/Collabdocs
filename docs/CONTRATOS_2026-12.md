# Contratos entre as partes — modernização dez/2026

Este documento fixa o que cada parte do sistema promete às outras. As três frentes (API .NET, Worker da Cloudflare e frontend Next.js) foram reescritas em paralelo a partir dele. Mudou um contrato? Mude aqui primeiro.

## 1. Identidade

- Um usuário é identificado pelo `sub` do JWT.
- Login OAuth (GitHub/Google): `sub` é o id da conta no provedor. Esse é o formato antigo, mantido para não perder documentos já existentes.
- Login de visitante: `sub = "guest-" + UUID v4`, e-mail `guest-<8 primeiros caracteres do uuid>@visitante.collabdocs.invalid`, nome `Visitante <Animal>` (ex.: "Visitante Capivara"). O domínio `.invalid` é reservado pela RFC 2606: nunca entrega e-mail.
- O e-mail é sempre comparado em minúsculas e sem espaços.

## 2. Tokens (todos HS256, assinados com `NEXTAUTH_SECRET`)

Nenhum token de acesso fica no navegador. O navegador só tem o cookie httpOnly do NextAuth.

| Token | Quem emite | Quem valida | `iss` | `aud` | Vida | Claims extras |
|---|---|---|---|---|---|---|
| Token de API | rota proxy `src/app/api/dotnet/[...path]/route.ts`, a cada requisição, a partir de `getToken()` | API .NET | `collabdocs-web` | `collabdocs-api` | 5 min | `sub`, `email`, `name`, `provider` |
| Token de colaboração | rota `src/app/api/collab-token/route.ts` | Worker, antes do upgrade do WebSocket | `collabdocs-web` | `collabdocs-collab` | 10 min | `sub`, `name`, `docId`, `role` (`owner`/`editor`/`viewer`) |

Regras de validação, iguais nos dois lados:

- O algoritmo tem de ser HS256; qualquer outro é recusado.
- `exp` é obrigatório; tolerância de relógio de 60 s.
- `iss` e `aud` são conferidos.
- O segredo precisa ter pelo menos 32 caracteres. Se faltar ou for curto, a API se recusa a subir.

O token de colaboração é emitido assim:

1. A rota `/api/collab-token?docId=<id>` lê a sessão.
2. Chama `GET /api/documents/{id}/permission` na API .NET, com um token de API.
3. Se a resposta for 200, assina um token com o `role` que a API devolveu. Se for 403 ou 404, devolve o mesmo código.

**A API .NET é a única fonte da verdade sobre permissões.** O Worker confia no `role` do token, que dura no máximo 10 minutos, e não consulta banco nenhum. A conexão também só vale até o `exp` do token (teto de 10 min): nessa hora o Durable Object fecha com 4401 e o cliente volta com token novo. Assim, revogar acesso ou rebaixar editor para leitor vale em até 10 minutos, mesmo com o WebSocket aberto. Se a renovação devolver 403 ou 404, o cliente para de tentar e mostra acesso negado.

## 3. API .NET (base `/api`; o navegador chama via `/api/dotnet/...`)

Saída JSON em snake_case (como hoje); entrada aceita camelCase ou snake_case. Erros sempre no formato `{ "error": "<mensagem em português>", "code": "<CODIGO>" }`. Toda requisição autenticada faz upsert do usuário (id, e-mail, nome, provedor) e liga ao `UserId` os convites pendentes feitos para o e-mail dele.

### Papéis

| Ação | owner | editor | viewer | sem acesso |
|---|---|---|---|---|
| Listar no painel / ler / histórico / exportar | sim | sim | sim | 404 (privado) |
| Editar conteúdo / criar versão | sim | sim | não (403) | 404 |
| Renomear | sim | sim | 403 | 404 |
| Excluir | sim | 403 | 403 | 404 |
| Gerenciar colaboradores e convites | sim | 403 | 403 | 404 |

- Documento público: qualquer usuário logado pode ler, como `viewer`, mas o documento não aparece no painel de quem não é colaborador.
- Sem acesso a documento privado: devolve 404, não 403, para não revelar que o documento existe.

### Rotas

- `GET /api/health` → `{ status: "ok" }`, só liveness, sem tocar no banco (o keep-alive do GitHub Actions bate aqui a cada 10 min e não pode manter o Neon acordado). `GET /api/health/db` → `{ status, database }`, testa o banco. Nenhum dos dois exige autenticação.
- `GET /api/documents?search=<texto>` → `{ documents: DocumentSummary[], count }`. A busca usa ILIKE em título e texto puro.
- `POST /api/documents` `{ title, content?, visibility? }` → 201 `{ document: Document }`. Título com 1 a 200 caracteres. `content` em HTML; o padrão é vazio.
- `GET /api/documents/{id}` → `{ document: Document }`.
- `GET /api/documents/{id}/permission` → `{ document_id, role, title }`.
- `PUT /api/documents/{id}` `{ title?, content?, yjsState?, expectedVersion?, snapshot? }` → `{ document: Document }`.
  - `content` é HTML do Tiptap, sanitizado no servidor, com no máximo 1 MB.
  - `yjsState` é o estado Yjs em base64, com no máximo 2 MB.
  - Se `snapshot: true`, ou se a última versão do histórico tiver mais de 10 minutos e o conteúdo mudou, grava uma `DocumentVersion` com o conteúdo **anterior**.
- `DELETE /api/documents/{id}` → 204.
- `GET /api/documents/{id}/versions` → `{ versions: VersionSummary[] }`, das mais novas para as mais antigas, no máximo 50.
- `GET /api/documents/{id}/versions/{versionId}` → `{ version: Version }`.
- `POST /api/documents/{id}/versions` `{ label? }` → 201 `{ version: VersionSummary }`. Cria uma versão manual com o conteúdo atual.
- `GET /api/documents/{id}/collaborators` → `{ collaborators: Collaborator[], total }`.
- `POST /api/documents/{id}/collaborators` `{ email, role: "editor"|"viewer" }` → 201 `{ collaborator }`. Se já existir, atualiza o papel.
- `PATCH /api/documents/{id}/collaborators/{collaboratorId}` `{ role }` → `{ collaborator }`.
- `DELETE /api/documents/{id}/collaborators/{collaboratorId}` → 204.
- `POST /api/documents/{id}/invites` `{ role: "editor"|"viewer", expiresInHours?: 1..168 (padrão 72) }` → 201 `{ invite: { id, token, role, expires_at } }`. O token puro só aparece nesta resposta; no banco fica apenas o SHA-256.
- `GET /api/documents/{id}/invites` → `{ invites: [{ id, role, expires_at, created_at, uses }] }`.
- `DELETE /api/documents/{id}/invites/{inviteId}` → 204.
- `GET /api/invites/{token}` → `{ document_id, document_title, role, owner_name, expires_at }`. Devolve 404 se o convite não existir, tiver expirado ou tiver sido revogado.
- `POST /api/invites/{token}/accept` → `{ document_id, role }`. Se a pessoa já tem papel maior, o papel não é rebaixado. O dono que aceita o próprio convite recebe apenas o id.
- `POST /api/demo/seed` → `{ created: number }`.
  - Só funciona para `sub` que começa com `guest-`; para os outros, devolve 403.
  - Se o visitante não tem documentos, cria três exemplos em HTML: um com títulos, listas, tabela e código; um de notas de reunião; e um guia de colaboração.
  - Também apaga, em lote, documentos e usuários visitantes criados há mais de 24 h.

### Formatos

```jsonc
// DocumentSummary
{ "id": "uuid", "title": "…", "excerpt": "até 160 caracteres de texto puro", "visibility": "private|public",
  "role": "owner|editor|viewer", "owner_id": "…", "owner_name": "…|null", "version": 3,
  "created_at": "ISO", "updated_at": "ISO", "collaborator_count": 2 }
// Document = DocumentSummary sem excerpt + { "content": "<html>", "yjs_state": "base64|null" }
// VersionSummary
{ "id": "uuid", "document_id": "uuid", "version": 7, "title": "…", "label": "…|null",
  "created_at": "ISO", "created_by": "sub", "created_by_name": "…" }
// Version = VersionSummary + { "content": "<html>" }
// Collaborator
{ "id": "uuid", "document_id": "uuid", "user_id": "…|null", "email": "…", "name": "…|null",
  "role": "editor|viewer", "created_at": "ISO" }
```

### Limites

- Rate limit por `sub`, com janela fixa de 1 minuto: 120 requisições por minuto em geral e 30 por minuto em escrita. Excedeu, devolve 429 com `Retry-After`.
- Conteúdo de até 1 MB e estado Yjs de até 2 MB.

## 4. Worker (Cloudflare) — tempo real

- Biblioteca: `y-partyserver` (servidor `YServer`, cliente `YProvider` de `y-partyserver/provider`).
- URL do WebSocket: `wss://<worker>/parties/collab-sessions/<docId>?token=<token de colaboração>`. O nome da party vem do binding `COLLAB_SESSIONS`.
- Antes do upgrade:
  - token ausente ou inválido → 401;
  - `docId` do token diferente da sala → 403.
  - Depois de validar, o Worker apaga os cabeçalhos `x-collab-*` que vieram do cliente e repassa ao Durable Object `x-collab-user`, `x-collab-name` e `x-collab-role`.
- No Durable Object:
  - Um `viewer` recebe atualizações e envia awareness (cursor e presença), mas **qualquer atualização de documento que ele enviar é descartada**.
  - Mensagens acima de 1 MB fazem o servidor fechar a conexão com código 1008. Mais de 1000 mensagens em 10 s numa conexão fecham com código 4429, que o cliente trata como corte transitório: reconecta e reenvia o que faltou. O limite antigo, de 100, cortava quem digita rápido e fazia perder texto.
  - Prazo da sessão: o Worker repassa o `exp` do token em `x-collab-exp`. O Durable Object fecha a conexão com código 4401 quando o prazo chega (timer) e também ao receber mensagem depois dele. O 4401 é transitório, como o 4429; 1008, 4001 e 4003 são negação definitiva.
  - Reconexão no cliente (`src/components/editor/collabPacing.ts`): backoff exponencial com jitter (base 500 ms, teto 30 s, metade fixa e metade sorteada). Depois de um 4429 a primeira tentativa espera de 2 a 4 s. Uma conexão que ficou aberta 10 s ou mais zera o backoff.
  - Cursor (awareness) em ritmo controlado no cliente: no máximo 10 mensagens por segundo; enquanto a pessoa digita, no máximo 1 por segundo, com a posição final enviada até 300 ms depois de parar. Cada tecla gera cerca de 1 mensagem, não 2. Mudanças de awareness recebidas do servidor não são reenviadas (eco).
- Persistência: o estado Yjs fica no armazenamento SQLite do Durable Object. `onLoad` lê e `onSave` grava (com debounce de 2 s e espera máxima de 10 s), dividido em pedaços de até 1 MB.
- `GET /api/health` → `{ status: "healthy" }`.
- CORS só no `/api/health`; o WebSocket não usa CORS.

## 5. Frontend

- O editor (Tiptap 3 + Yjs) aplica `yjs_state` da API antes de conectar. Se a sala e o estado estiverem vazios mas `content` existir (documento antigo), quem tem papel de edição semeia o conteúdo uma única vez.
- O editor salva na API (`content` em HTML e `yjsState`) com debounce de 3 s após mudanças locais, e também ao sair da página. Só `owner` e `editor` salvam.
- Restaurar uma versão é uma ação de cliente: o editor recebe o HTML da versão (`setContent`), a mudança se propaga pelo CRDT a todos e é salva com `snapshot: true`.
- A rota proxy faz até duas novas tentativas para 502, 503 e 504. Se a espera passar de 4 s, a interface mostra "Acordando o servidor…".
