# ADR 0005 — Colaboração em tempo real com Yjs (CRDT) em Durable Objects

- Status: aceita
- Data: 15/12/2026

## Contexto

O editor antigo era um `<textarea>`. Cada tecla enviava o documento inteiro pelo WebSocket, e quem recebia substituía o próprio texto pelo recebido: a última escrita vencia ("last-write-wins"). Com duas pessoas digitando ao mesmo tempo, o texto de uma apagava o da outra (ver `docs/AUDITORIA_2026-12.md`, seção 4).

Além disso, o Durable Object reenviava qualquer mensagem sem checar o papel de quem enviou: um leitor conseguia alterar o texto de todos. A autorização do WebSocket consultava o D1, mas os documentos moram no PostgreSQL. As duas fontes de verdade discordavam.

## Opções avaliadas

| Opção | Avaliação |
|---|---|
| Transformação operacional (OT) própria | Correta só com um servidor central que reordena operações. Muito código para pouca demo. |
| Bloqueio por parágrafo | Evita a perda, mas não é edição simultânea de verdade. |
| **Yjs (CRDT)** | Cada cliente aplica mudanças locais na hora, e todos convergem para o mesmo texto sem coordenação. Tem integração oficial com o Tiptap: colaboração, cursores e desfazer por usuário. **Escolhida.** |
| Automerge | CRDT equivalente, mas sem integração madura com o Tiptap. |
| Liveblocks, Tiptap Cloud, PartyKit hospedado | Serviços pagos ou com limites de plano. Violam a regra de custo zero. |

Servidor Yjs:

- **`y-partyserver`** (da Cloudflare, sobre `partyserver`): roda dentro de um Durable Object comum, tem ganchos `onLoad`/`onSave` para persistência e aceita a classe já existente sem nova migração de DO. **Escolhido.**
- `y-durableobjects`: equivalente, mas com menos manutenção e acoplado ao Hono.

## Decisão

1. **Editor**: Tiptap 3 com `Collaboration` (Yjs) e `CollaborationCaret`, que mostra cursores com nome e cor.
2. **Servidor**: o Durable Object `DocumentSession` vira um `YServer`. Há uma sala por documento, e o estado Yjs fica no SQLite do próprio DO (plano gratuito).
3. **Autorização antes do upgrade**:
   - a rota `/api/collab-token` do Next pergunta à API .NET o papel do usuário no documento e assina um token de 10 minutos com `docId` e `role`;
   - o Worker valida assinatura, `iss`, `aud`, `exp` e `docId` antes de aceitar o WebSocket;
   - **a API .NET é a única fonte da verdade de permissões**, e o D1 deixa de ser consultado.
4. **Leitor**: recebe as atualizações e envia presença, mas o servidor descarta qualquer atualização de documento vinda dele.
5. **Persistência dupla**:
   - o DO guarda o estado Yjs para a sessão ao vivo;
   - os clientes com permissão de edição salvam na API, a cada 3 s de inatividade, o HTML (para busca, histórico e exportação) e o estado Yjs em base64 (para recuperação caso o DO perca o estado).
   - Ao abrir um documento, o cliente aplica o estado salvo antes de conectar. O Yjs mescla estados repetidos sem duplicar.
6. **Documentos antigos**, sem estado Yjs: o primeiro editor que entra semeia o HTML uma única vez. Uma marca no mapa `meta` do Y.Doc impede uma segunda semeadura.

## Consequências

- Edição simultânea sem perda de texto, offline com sincronização ao voltar, e desfazer por usuário.
- Restaurar uma versão é uma edição comum: o HTML da versão entra pelo CRDT e chega a todos.
- O nome no cursor vem do awareness, que o cliente controla. Um cliente modificado poderia exibir outro nome no cursor, mas não ganha nenhuma permissão: o papel vem do token assinado. Risco aceito e documentado.
- O token vai na query string do WebSocket, porque navegadores não permitem cabeçalhos no upgrade. Ele vale só 10 minutos e só para uma sala.
- O D1 e o CRUD REST do Worker deixam de ser usados e foram removidos.
- O log de invocações do Worker está desligado (`invocation_logs = false`), para que a URL com o token não vá para os logs da Cloudflare.

## Riscos residuais aceitos

- **Revogação leva até 10 minutos.** O papel é verificado na conexão. A sessão, porém, vence no `exp` do token (teto de 10 min): o Durable Object fecha com 4401, e o cliente reconecta pedindo token novo à API, que reconfere o papel. Até lá, quem perdeu acesso continua conectado. Um editor rebaixado a leitor mantém a interface editável até recarregar, mas suas escritas são descartadas no servidor depois da reconexão. Revogação instantânea exigiria a API avisar o Worker, o que não foi feito.
- **Conexão sem cabeçalho `Origin`.** É aceita, porque clientes fora do navegador não o enviam. O token assinado continua obrigatório.
- **Sem limite total de tamanho do documento no DO.** Mensagens acima de 1 MB fecham a conexão com código 1008. Rajadas acima de 1000 mensagens em 10 s fecham com código 4429, que é transitório: o cliente reconecta, e cada sala aceita no máximo 50 conexões. Um editor legítimo ainda pode fazer o documento crescer aos poucos. A API limita `yjsState` a 2 MB por gravação.
- **Awareness e clientID controlados pelo cliente.** Um cliente modificado pode falsificar nome, cor e clientID no cursor. Ele não ganha permissão alguma.
- **`ALLOWED_ORIGINS`.** Fica em `[vars]` no `wrangler.toml`. Se também existir como secret com o mesmo nome, o deploy entra em conflito; a variável deve existir em um só lugar.
