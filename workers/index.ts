import { routePartykitRequest } from 'partyserver';
import { logger } from './lib/logger';
import { verifyCollabToken } from './collaboration/token';
import { isOriginAllowed } from './collaboration/limits';

export { DocumentSession } from './collaboration/DocumentSession';

export interface Env {
  /** Segredo HS256 compartilhado com Next.js e API .NET (mínimo 32 caracteres). Via `wrangler secret put`. */
  NEXTAUTH_SECRET: string;
  /** Origens permitidas no upgrade do WebSocket e no CORS do /api/health (vírgulas). */
  ALLOWED_ORIGINS?: string;
  COLLAB_SESSIONS: DurableObjectNamespace;
}

const ROOM_NAME = /^[A-Za-z0-9_-]{1,64}$/;

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extra },
  });
}

/** CORS só para /api/health; o WebSocket não usa CORS (a defesa dele é a checagem de Origin). */
function healthCors(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  if (!origin || !isOriginAllowed(origin, env.ALLOWED_ORIGINS)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    Vary: 'Origin',
  };
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // Atenção: nunca registre url.search; ela carrega o token no upgrade.
    const path = url.pathname;

    if (path === '/api/health') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: healthCors(request, env) });
      }
      if (request.method === 'GET') {
        return json({ status: 'healthy' }, 200, healthCors(request, env));
      }
      return json({ error: 'Método não permitido', code: 'METODO' }, 405, { Allow: 'GET, OPTIONS' });
    }

    const routed = await routePartykitRequest(request, env as unknown as Cloudflare.Env, {
      // Só WebSocket entra nas salas; qualquer outra requisição a /parties/... é recusada.
      onBeforeRequest: () => json({ error: 'Use WebSocket', code: 'UPGRADE_NECESSARIO' }, 426),
      onBeforeConnect: async (req, lobby) => {
        if (lobby.className !== 'COLLAB_SESSIONS' || !ROOM_NAME.test(lobby.name)) {
          return json({ error: 'Sala inválida', code: 'SALA_INVALIDA' }, 400);
        }

        // Impede sequestro de WebSocket entre sites (navegador não aplica CORS ao WS).
        const origin = req.headers.get('Origin');
        if (!isOriginAllowed(origin, env.ALLOWED_ORIGINS)) {
          logger.warn('origem recusada', { room: lobby.name, origin });
          return json({ error: 'Origem não permitida', code: 'ORIGEM' }, 403);
        }

        const token = new URL(req.url).searchParams.get('token');
        const result = await verifyCollabToken(token, env.NEXTAUTH_SECRET, lobby.name);
        if (!result.ok) {
          logger.warn('upgrade recusado', { room: lobby.name, status: result.status, reason: result.reason });
          if (result.status === 500) {
            return json({ error: 'Servidor mal configurado', code: 'CONFIG' }, 500);
          }
          return json(
            result.status === 403
              ? { error: 'Token não vale para este documento', code: 'SALA_DIFERENTE' }
              : { error: 'Token ausente, inválido ou expirado', code: 'TOKEN_INVALIDO' },
            result.status
          );
        }

        // Apaga qualquer x-collab-* e x-partykit-* enviado pelo cliente e repassa só o verificado.
        // O nome vai em URL-encode porque cabeçalhos HTTP não aceitam todos os caracteres Unicode.
        const headers = new Headers(req.headers);
        for (const key of [...headers.keys()]) {
          if (key.startsWith('x-collab-') || key.startsWith('x-partykit-')) headers.delete(key);
        }
        headers.set('x-collab-user', result.claims.userId);
        headers.set('x-collab-name', encodeURIComponent(result.claims.name));
        headers.set('x-collab-role', result.claims.role);
        headers.set('x-collab-exp', String(result.claims.exp));
        return new Request(req, { headers });
      },
    });

    return routed ?? json({ error: 'Não encontrado', code: 'NAO_ENCONTRADO' }, 404);
  },
} satisfies ExportedHandler<Env>;

export default worker;
