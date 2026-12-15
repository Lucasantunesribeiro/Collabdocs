# ADR 0001 — Hospedagem da API .NET: Render Free + Neon Free

- Status: aceita
- Data: 15/12/2026
- Substitui: AWS Lambda + Function URL (suspensa; ver `docs/AUDITORIA_2026-12.md`, seção 3)

## Contexto

A API .NET (documentos, permissões, histórico, convites) rodava numa AWS Lambda. A função foi suspensa e passou a responder 403, então o painel parou de listar e de criar documentos.

O projeto é uma demo de portfólio, com quatro exigências:

1. custo zero;
2. nenhum cartão de crédito cadastrado;
3. o link público https://collabdocs-app.vercel.app/ não muda;
4. a API continua sendo .NET 9 em container Docker, com PostgreSQL.

## Opções avaliadas

A tabela completa, com fontes, está na seção 8 da auditoria. Resumo:

| Opção | Por que não / por que sim |
|---|---|
| Render Free | Container Docker, 750 h/mês (um serviço ligado o mês todo), sem cartão. Dorme após 15 min sem tráfego e leva cerca de 1 min para acordar. **Escolhida.** |
| Railway Free | Crédito de US$ 5/mês. Um keep-alive consumiria o crédito. Plano B. |
| Azure App Service F1 | A conta gratuita exige cartão, e o F1 não roda container próprio. |
| Azure Container Apps | Sem cartão só via Azure for Students. |
| Koyeb | O plano gratuito está sendo removido e exige forma de pagamento. |
| Fly.io, Northflank, Cloud Run | Exigem cartão ou conta de faturamento. |
| Mover a lógica para Vercel/Worker | Exigiria reescrever em TypeScript a camada que mais demonstra .NET no portfólio (Clean Architecture, EF Core, MediatR, Outbox). Rejeitada. |

Banco de dados:

- **Neon Free**: PostgreSQL gerenciado, sem pausa do projeto por inatividade. A computação suspende após 5 min ociosa e acorda sozinha na primeira consulta.
- Não usamos o Postgres gratuito do Render, que apaga o banco depois de 30 dias.

## Decisão

1. A API roda no **Render Free** como serviço Docker, descrito em `render.yaml`. O Render faz deploy automático a cada push na `main`, de graça.
2. O banco fica no **Neon Free**. As migrações do EF Core rodam na partida, com nova tentativa enquanto o Neon acorda.
3. Redis e RabbitMQ ficam desligados em produção. O código degrada sozinho: `NullDocumentCacheService`, e o `OutboxPublisherService` só é registrado quando `RabbitMQ:Host` existe. Continuam disponíveis no `docker-compose.yml` local.
4. **Keep-alive**: o workflow `.github/workflows/keep-alive.yml` chama `GET /api/health` a cada 10 min.
   - Esse endpoint **não toca no banco**, para não manter o Neon acordado e gastar a cota de computação.
   - A checagem do banco fica em `GET /api/health/db`.
5. **Partida a frio**: o proxy do Next (`src/app/api/dotnet/[...path]/route.ts`) faz até duas novas tentativas para 502, 503 e 504. A interface mostra "Acordando o servidor…" quando a resposta demora mais de 4 s. A demo funciona mesmo com a API dormindo; só fica mais lenta na primeira requisição.

## Consequências

- O custo mensal é zero e não há cartão cadastrado em lugar nenhum.
- A primeira requisição depois de um período ocioso pode levar até 1 min, se o cron do GitHub atrasar.
- O GitHub desativa workflows agendados depois de 60 dias sem atividade no repositório. Nesse caso, o estado "acordando" continua cobrindo a demo.
- Com 0,1 CPU, a partida do .NET é lenta (cerca de 20 a 40 s). A imagem usa o runtime `aspnet` enxuto e roda como usuário não-root.
- **A troca de hospedagem não muda o link público.** O navegador só chama `/api/dotnet/...` na Vercel. A URL do Render fica em `DOTNET_API_URL`, variável só do servidor.
