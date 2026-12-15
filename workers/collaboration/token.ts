import { jwtVerify, errors } from 'jose';

/**
 * Verificação do token de colaboração (contrato: docs/CONTRATOS_2026-12.md, seção 2).
 * Função pura em relação ao ambiente: recebe segredo e sala, devolve resultado tipado.
 * Fica fora do Durable Object para ser testável em Node e usada antes do upgrade do WebSocket.
 */

export const COLLAB_ISSUER = 'collabdocs-web';
export const COLLAB_AUDIENCE = 'collabdocs-collab';
export const CLOCK_TOLERANCE_SECONDS = 60;
export const MIN_SECRET_LENGTH = 32;

export type CollabRole = 'owner' | 'editor' | 'viewer';
const ROLES: readonly string[] = ['owner', 'editor', 'viewer'];

export interface CollabClaims {
  userId: string;
  name: string;
  docId: string;
  role: CollabRole;
  /** Expiração do token em segundos (claim exp, sempre presente: requiredClaims). */
  exp: number;
}

export type TokenResult =
  | { ok: true; claims: CollabClaims }
  // 401 = token ausente/inválido; 403 = token válido para outra sala; 500 = segredo mal configurado.
  | { ok: false; status: 401 | 403 | 500; reason: string };

export function isCollabRole(value: unknown): value is CollabRole {
  return typeof value === 'string' && ROLES.includes(value);
}

export async function verifyCollabToken(
  token: string | null | undefined,
  secret: string | undefined,
  roomDocId: string
): Promise<TokenResult> {
  // Falha fechada: sem segredo decente, ninguém entra (nunca aceitar "qualquer coisa").
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return { ok: false, status: 500, reason: 'segredo ausente ou curto' };
  }
  if (!token) return { ok: false, status: 401, reason: 'token ausente' };

  let payload;
  try {
    ({ payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      // Só HS256: impede troca de algoritmo (ex.: "none", RS256 com a chave tratada como segredo).
      algorithms: ['HS256'],
      issuer: COLLAB_ISSUER,
      audience: COLLAB_AUDIENCE,
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      // jose só valida exp se ele existir; requiredClaims o torna obrigatório.
      requiredClaims: ['exp', 'sub'],
    }));
  } catch (err) {
    const reason =
      err instanceof errors.JWTExpired
        ? 'token expirado'
        : err instanceof errors.JOSEError
          ? err.code
          : 'token inválido';
    return { ok: false, status: 401, reason };
  }

  const { sub, name, docId, role, exp } = payload as Record<string, unknown>;
  if (typeof sub !== 'string' || !sub || typeof docId !== 'string' || !docId || !isCollabRole(role)) {
    return { ok: false, status: 401, reason: 'claims inválidos' };
  }
  if (docId !== roomDocId) {
    return { ok: false, status: 403, reason: 'token de outra sala' };
  }

  return {
    ok: true,
    claims: {
      userId: sub,
      name: typeof name === 'string' ? name.slice(0, 100) : '',
      docId,
      role,
      exp: exp as number,
    },
  };
}
