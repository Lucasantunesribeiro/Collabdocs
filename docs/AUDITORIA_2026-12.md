# Auditoria do CollabDocs — dezembro de 2026

Data: 15/12/2026. Branch: `feat/modernizacao-2026-12`. Base: `main` em `c5fff90`.

Esta é a Fase 1 da modernização. Nenhum código foi alterado para produzi-la. Tudo o que está aqui foi medido em produção (https://collabdocs-app.vercel.app/) ou executado localmente nesta data.

## 1. Resumo em uma página

O que está bom hoje:

- A landing, a tela de login e a demo estática carregam, com zero erros no console e sem rolagem lateral a 360 px.
- O Worker da Cloudflare está no ar (`/api/health` responde 200 e o D1 está ok).
- Typecheck, lint, Vitest, build do Next, build .NET e testes .NET passam. São 80 testes executados e aprovados.

O que impede o produto de funcionar:

1. **A API .NET está fora do ar.** A Lambda foi suspensa: tanto a Function URL quanto o proxy `/api/dotnet/health` respondem `403 {"Message":null}`. Sem ela não há como listar, criar, editar nem apagar documentos.
2. **O login com Google está quebrado.** O Google responde "The OAuth client was disabled" (`disabled_client`). Só o login com GitHub funciona.
3. **A colaboração em tempo real não funciona com documentos reais e perde texto.** O WebSocket autoriza consultando o D1, mas os documentos vivem no Postgres. Cada tecla envia o documento inteiro, e quem recebe substitui tudo. Detalhes na seção 4.
4. **A autorização no WebSocket não existe.** Qualquer conectado, inclusive um leitor, pode alterar o texto e se passar por outro usuário.
5. **Há credenciais no histórico do git de um repositório público.** Detalhes na seção 5.1; nenhum valor é reproduzido aqui.

## 2. Estado real da stack

| Item | O que o pedido dizia | O que o código tem |
|---|---|---|
| Next.js | 15.5 | **14.2.35** (`package.json`), em todos os branches |
| React | 19 | **18.2.0** |
| NextAuth | — | 4.24.13 |
| .NET | — | SDK 9, pacotes EF Core / Npgsql / JwtBearer 8.0.8 |
| Worker | — | wrangler 4.77, `compatibility_date` 2024-08-20 |

O README acerta ao dizer "Next.js 14". A atualização para Next 15 entra no plano como modernização, não como correção de documentação.

## 3. Produção, testada no navegador

Telas capturadas com Playwright em `docs/auditoria-2026-12/`.

| Página | Desktop | Celular 360 px | Console | Observação |
|---|---|---|---|---|
| `/` | ok (`01-home-desktop.png`) | ok (`06-home-360.png`) | 0 erros | Os nomes dos ícones ("bolt", "storage", "lock") aparecem como texto até a fonte Material Symbols carregar |
| `/document/demo` | ok (`02`, `03`) | ok (`07`) | 0 erros | É uma página estática com `<textarea>` mostrando Markdown cru. Os números ("3 colaboradores", "156 alterações") são ilustrativos. Não há WebSocket nem gravação real |
| `/dashboard` sem login | redireciona para `/auth/signin` (`04`) | — | 0 erros | O redirecionamento acontece no cliente, porque o middleware não é carregado (seção 6) |
| Login GitHub | leva ao GitHub com `redirect_uri` correto | — | — | Fluxo OAuth íntegro até a tela do GitHub |
| Login Google | **erro `disabled_client`** | — | — | O cliente OAuth no Google Cloud foi desativado |
| `/api/dotnet/health` | **403** | — | — | A Lambda está suspensa |
| Worker `/api/health` | 200 | — | — | `{"status":"healthy","checks":{"database":{"status":"ok"}}}` |

### 3.1 Lighthouse (celular, produção)

| Página | Desempenho | Acessibilidade | Boas práticas | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 76 | 98 | 100 | 100 | 4,9 s | 0,002 | 30 ms |
| `/auth/signin` | 77 | 100 | 100 | 100 | 4,6 s | 0 | 30 ms |
| `/document/demo` | 74 | 100 | 100 | 100 | 4,7 s | 0,076 | 90 ms |

A causa principal do LCP alto é um único CSS do Google Fonts. Ele carrega Inter, Manrope e Material Symbols Outlined em versão variável (quatro eixos), bloqueia a renderização e custa cerca de 2,4 s no celular simulado. A correção é usar `next/font` para as fontes de texto e trocar Material Symbols por ícones SVG (o projeto já tem `lucide-react`). Há também 123 KiB de JavaScript não usado.

### 3.2 axe-core 4.10 (home, WCAG 2 A/AA + boas práticas)

Três violações de impacto moderado:

- `heading-order`: um `h3` aparece sem `h2` antes, nos cartões da landing.
- `landmark-one-main`: a página não tem `<main>`.
- `region`: conteúdo fora de qualquer landmark (`#conteudo`).

## 4. Colaboração: por que o texto se perde

Como funciona hoje:

- O conteúdo é salvo só no Postgres, por um `PUT` com o texto inteiro (`src/lib/secure-api.ts:156-163`). O `PUT` não envia `ExpectedVersion`, e o handler só verifica a versão quando ela vem (`UpdateDocumentHandler.cs:19`). Resultado: vence quem grava por último.
- Cada tecla transmite o documento inteiro pelo WebSocket, e quem recebe substitui o texto todo (`CollaborativeEditor.tsx:54,77,93`).
- Cada cliente salva 2 s depois da própria digitação.
- Ao abrir o documento, uma cópia antiga do `localStorage` substitui o conteúdo do servidor (`CollaborativeEditor.tsx:173-178`).
- O Durable Object não guarda estado. Quem entra depois não recebe o texto atual.

Consequência: se duas pessoas digitam ao mesmo tempo, cada uma apaga o que a outra escreveu e o cursor pula. O último `PUT` sobrescreve o anterior.

Além disso, o WebSocket confere a existência e a visibilidade do documento no **D1** (`workers/api/router.ts:200`, `workers/infrastructure/db.ts:272-298`). Os documentos, porém, são criados no **Postgres**, e nada sincroniza os dois bancos. Na prática, documentos reais recebem 403 no WebSocket, e o front engole o erro (`ws.onerror = () => {}`). Se a consulta ao D1 falhar, o código libera o acesso.

## 5. Segurança

### 5.1 Credenciais no histórico do git (crítico)

O repositório é público. Foram encontrados valores com formato real nos seguintes commits (nenhum valor é reproduzido aqui):

| Commit | Arquivo | Tipo |
|---|---|---|
| `151252d` | `wrangler.toml` | Client secret do Google OAuth |
| `a4d4850`, `0751865` | `wrangler.toml`, `env.example` | Client secret do GitHub OAuth |
| `9cda1b8` | `apps/web/vercel-env-setup.md` | `NEXTAUTH_SECRET` |

Ação: **rotacionar as três**. Apagar dos arquivos não remove do histórico, e o pedido proíbe reescrever o histórico. A rotação exige login nos painéis do GitHub, do Google Cloud e do Vercel, então fica com o Lucas. Os passos estão na seção 8.

Não foram encontradas chaves AWS (`AKIA`), chaves privadas nem tokens da Cloudflare. As senhas de Postgres em `appsettings.json`, `docker-compose.yml` e `aws/cloudformation.yml` são placeholders.

### 5.2 Matriz de autorização atual

| Operação | Dono | Editor | Leitor | Estranho logado | Anônimo |
|---|---|---|---|---|---|
| Listar (.NET) | sim | sim (por e-mail) | sim | **vê todos os docs públicos de todos, com conteúdo** | 401 |
| Ler (.NET) | sim | **403 em privado** | **403 em privado** | sim, se público | 401 |
| Criar | sim | sim | sim | sim | 401 |
| Renomear/atualizar | sim | **403** | 403 | 403 | 401 |
| Apagar | sim | não | não | não | 401 |
| Gerenciar colaboradores | sim | não | não | não | 401 |
| Conectar WebSocket | só se o doc existir no D1 | idem | idem | sim, se público no D1 | 401 |
| Enviar edição por WebSocket | **qualquer conectado** | sim | **sim** | **sim** | — |

Falhas:

- **Crítica.** `DocumentSession.ts:70-74` repassa qualquer mensagem sem checar papel, formato, tamanho nem frequência. Um leitor pode alterar o texto e forjar `userId`, `userName` e eventos de entrada/saída.
- **Alta.** O colaborador convidado é gravado com `UserId = string.Empty` (`AddCollaboratorHandler.cs:26`), e nenhum código o vincula depois. `CanView`/`CanEdit` comparam apenas `UserId` (`Document.cs:48,56`), então o editor convidado recebe 403.
- **Média.** As identidades divergem: o Worker usa `user-${sub}` e o .NET usa `sub` puro.
- **Média.** O front fixa `permission: 'owner'` (`secure-api.ts:144`), então todos veem os botões de dono.
- **Baixa.** A API REST do Worker sobre o D1 continua exposta e cria documentos públicos por padrão. O .NET cria privados.

### 5.3 JWT e sessão

- Sessão e `workerToken` valem 30 dias, sem revogação. O Worker aceita token **sem `exp`** (`workers/middleware/auth.ts:137`). Média.
- O .NET não fixa `ValidAlgorithms` nem valida issuer/audience. Baixa.
- `appsettings.json` traz um `Jwt:Secret` de exemplo versionado. Se a variável de ambiente faltar, a API sobe com uma chave conhecida e aceita tokens forjados. Alta, condicional.
- O token do WebSocket vai na query string (`?token=`) e é repassado ao Durable Object com a URL inteira, com `observability` ligado. O token precisa ser de vida curta.
- O access token do provedor OAuth vai para a sessão do navegador (`src/lib/auth.ts:67`) sem necessidade. Média.
- E-mails são registrados em log nos callbacks do NextAuth e no `middleware.ts`. Baixa, mas é dado pessoal.

### 5.4 Rate limit e XSS

- O rate limit existe só no Worker: 20 requisições por minuto por IP, via Durable Object, liberando tudo se falhar. Não cobre mensagens WebSocket, a API .NET, o proxy `/api/dotnet` nem o NextAuth.
- XSS: hoje não há caminho de renderização como HTML (`<textarea>` e texto escapado pelo React). Isso muda com o editor rico; a sanitização entra junto com o Tiptap. O único `innerHTML` está em `temp-deploy/index.html`, uma página morta.

### 5.5 Dependências vulneráveis

- `npm audit`: 4 críticas, 12 altas, 8 moderadas.
  - Críticas em `next` 14.2.35 (corrigida na linha 15 e na 16), `next-auth` 4.24.13 (corrigida em 4.24.15), `vitest` 1.x e `tinypool`.
  - As altas vêm de `postcss`, `vite`, `eslint-config-next` 14 e de um `wrangler@3` antigo trazido por `@cloudflare/vitest-pool-workers` 0.5.
- NuGet: `Microsoft.Extensions.Caching.Memory` 8.0.0 e `System.Text.Json` 8.0.4 (altas), `SSH.NET` 2024.1.0 (alta, só no projeto de testes), OpenTelemetry 1.9.0 (moderadas). Nenhuma crítica.

## 6. Dívida técnica e código morto

- **`middleware.ts` na raiz não é carregado.** Com `src/app`, o Next exige `src/middleware.ts`. O build não lista "ƒ Middleware" e `.next/server/middleware-manifest.json` sai com `"middleware": {}`. As páginas se protegem só no cliente.
- `src/lib/auth.ts:28` aponta erros para `/auth/error`, rota que não existe.
- Fila de e-mail: `workers/queues/emailConsumer.ts` está desligado (o handler está comentado, e `NOTIFICATION_QUEUE` é sempre `undefined`), porque Queues exige plano pago. O README anuncia o e-mail como recurso.
- Mortos ou legados: `aws/` (CloudFormation, App Runner, ECS, deploy via Lambda), `.github/workflows/deploy.yml` (deploy para a Lambda suspensa), `temp-deploy/`, as funções de rate limit em D1 e a tabela `rate_limits`, todo o CRUD do Worker sobre o D1 (o front usa só o .NET), e o campo `workerUrl` em `secure-api.ts`.
- D1 e Postgres duplicam as tabelas de documentos e colaboradores, sem sincronia.
- `tsconfig.tsbuildinfo` (artefato de build) está versionado.
- Front:
  - O modo de visualização não mostra o conteúdo.
  - Erros 403, 404 e de rede viram a mesma mensagem.
  - Não há `error.tsx`, `not-found.tsx` nem error boundary, então um erro de renderização vira tela branca.
  - O WebSocket não reconecta, e o selo "Online" é fixo.
  - Os botões de formatação não fazem nada.
  - Não existe UI para renomear.
  - O conteúdo fica salvo no `localStorage` depois do logout.
  - Não há tema escuro, i18n nem estado offline.
- Testes:
  - O Playwright não sobe o servidor sozinho (`webServer` ausente).
  - Um spec chama a rota `/debug/clean-database-public`.
  - Os testes de integração .NET falham nesta máquina com `DOCKER_HOST=npipe:////./pipe/docker_engine` (problema do Testcontainers 4.1 com essa forma de URI). Sem a variável, passam.
- `CLAUDE.md` local diverge do código em três pontos (biblioteca de JWT, lugar do rate limit e lugar de `ALLOWED_ORIGINS`).

## 7. Testes executados localmente

| Comando | Resultado |
|---|---|
| `npm run typecheck` | 0 erros |
| `npm run typecheck:workers` | 0 erros |
| `npm run lint` | 0 erros, 6 avisos (4 `exhaustive-deps`, 2 `no-img-element`) |
| `npm run test` (Vitest) | 41/41 |
| `npm run build` | ok |
| `dotnet build` | 0 erros, 3 avisos |
| `dotnet test` unitários | 30/30 |
| `dotnet test` integração (Testcontainers + Postgres) | 9/9 (sem `DOCKER_HOST`) |
| `playwright test --list` | 10 testes E2E listados, não executados (exigem servidores locais) |
| `wrangler dev` + `/api/health` | 200 |

Total executado e aprovado: **80 testes** (41 Vitest, 30 unitários .NET, 9 de integração .NET).

## 8. Decisão de hospedagem da API .NET

Critérios do pedido: grátis, sem cartão de crédito, container Docker, Postgres gerenciado à parte.

| Opção | Sem cartão? | Recursos | Dorme? | Veredito |
|---|---|---|---|---|
| **Render Free** | sim, segundo a documentação (há relatos isolados de pedido de cartão) | 0,1 CPU, 512 MB, 750 h/mês | após 15 min sem tráfego; acorda em cerca de 1 min | **Escolhida** |
| Railway Free | sim | até 1 vCPU, 0,5 GB, crédito de US$ 5/mês | após 5–10 min | Plano B |
| Azure App Service F1 | conta free exige cartão de crédito | 60 min de CPU/dia | — | Descartada: cartão, e container próprio não suportado no F1 |
| Azure Container Apps | só sem cartão via Azure for Students | 180 mil vCPU-s/mês | escala a zero | Descartada, salvo e-mail universitário |
| Koyeb | não: plano Starter em remoção, exige forma de pagamento | — | — | Descartada |
| Fly.io, Northflank, Cloud Run | exigem cartão ou conta de faturamento | — | — | Descartadas |
| Hugging Face Spaces | Docker agora exige plano pago | — | — | Descartada |
| Cloudflare Containers | só no Workers Paid | — | — | Descartada |

Por que Render e não Railway:

1. O pedido exige um "keep-alive" por cron do GitHub Actions. No Render, 750 h/mês cobrem um serviço ligado o mês inteiro, então o cron não estoura a cota. No Railway, manter o serviço acordado consumiria todo o crédito de US$ 5.
2. O repositório já tem um `render.yaml` para o serviço Docker.
3. O previsível ganha do rápido numa demo de portfólio. A CPU baixa do Render afeta sobretudo a partida a frio, e o keep-alive mais o estado "acordando o servidor…" cobrem esse caso.

Riscos aceitos e mitigação:

- O cron do GitHub pode atrasar e é desativado após 60 dias sem atividade no repositório. Mitigação: o front mostra "acordando o servidor…" e tenta de novo, então a demo funciona mesmo com a API dormindo.
- **O Postgres do Render não será usado**, porque o plano grátis apaga o banco em 30 dias. O banco fica no **Neon Free**: 1 GB, sem pausa do projeto por inatividade, suspende a computação após 5 min e acorda sozinho.
- Redis e RabbitMQ ficam desligados em produção. O código já degrada para `NullDocumentCacheService` e não registra o `OutboxPublisherService` sem `RabbitMQ:Host`.

O que depende do Lucas (login e chaves; eu não digito senha):

1. Criar conta no Render (com GitHub) e conectar o repositório.
2. Criar projeto no Neon e colar a connection string como variável de ambiente no Render.
3. Rotacionar os três segredos da seção 5.1: gerar um `NEXTAUTH_SECRET` novo e colá-lo no Vercel, na Cloudflare (`wrangler secret put`) e no Render; regenerar o client secret do GitHub OAuth; regenerar ou recriar o cliente OAuth do Google e reativá-lo.
4. Atualizar `DOTNET_API_URL` no Vercel para a URL do Render.

## 9. Plano priorizado

### Fase 2: produção funcionando

1. API no Render com Neon. Remover o fallback de `Jwt:Secret`, fixar HS256, exigir `exp`, issuer e audience.
2. Proxy do Next apontando para o Render. Estado "acordando o servidor…" com nova tentativa, e cron de keep-alive no GitHub Actions.
3. Login de visitante (Credentials provider): usuário de demonstração por sessão, documentos de exemplo, limpeza periódica.
4. Mover o middleware para `src/middleware.ts`, criar `/auth/error`, tirar e-mail dos logs e tirar o access token da sessão.
5. Remover código morto (`aws/`, `deploy.yml` da Lambda, `temp-deploy/`, consumidor de fila, CRUD do Worker sobre o D1) e corrigir o README.

### Fase 3: produto

1. Tiptap + Yjs com `y-partyserver`/`y-durableobjects` no Durable Object grátis: CRDT, cursores, presença, persistência e reconexão.
2. A autorização do WebSocket deixa de consultar o D1. O Next pede o papel à API .NET, que é a fonte única, e emite um token curto (5 min) com `docId` e `role`. O Worker valida esse token antes do upgrade e descarta atualizações Yjs vindas de leitores.
3. Vincular colaboradores por e-mail no login. Link de convite copiável, com e-mail opcional via Resend.
4. Histórico de versões com restauração, busca, exportação em Markdown e PDF, tema claro e escuro, PT/EN, layout a partir de 360 px.
5. `next/font` no lugar do Google Fonts CSS, ícones SVG, `<main>` e hierarquia de títulos corrigida. Meta: Lighthouse ≥ 90 nas quatro categorias no celular.

### Fase 4: qualidade e segurança

1. Matriz de autorização (operações × papéis) testada na API e no Worker.
2. Playwright com duas sessões provando que não há perda de texto, e smoke E2E em produção.
3. Rate limit na API .NET e nas mensagens WebSocket. Sanitização do HTML do editor.
4. Atualizar `next`, `next-auth`, `vitest`, `@cloudflare/vitest-pool-workers` e os pacotes NuGet vulneráveis.
5. CI com typecheck, lint, testes, build e smoke após o deploy.

### Fase 5: documentação

Novo README, ADRs de hospedagem e de CRDT, e `docs/RELATORIO_2026-12.md`.
