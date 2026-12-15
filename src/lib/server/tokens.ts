import { SignJWT } from 'jose'

// Contrato docs/CONTRATOS_2026-12.md seção 2. Só roda no servidor.
export const TOKEN_ISSUER = 'collabdocs-web'
export const API_AUDIENCE = 'collabdocs-api'
export const COLLAB_AUDIENCE = 'collabdocs-collab'
export const API_TOKEN_TTL_SECONDS = 5 * 60
export const COLLAB_TOKEN_TTL_SECONDS = 10 * 60

export type CollabRole = 'owner' | 'editor' | 'viewer'

export interface ApiTokenClaims {
  sub: string
  email?: string
  name?: string
  provider?: string
}

function secretKey(secret: string | undefined): Uint8Array {
  if (!secret || secret.length < 32) {
    throw new Error('NEXTAUTH_SECRET ausente ou com menos de 32 caracteres')
  }
  return new TextEncoder().encode(secret)
}

export async function signApiToken(
  claims: ApiTokenClaims,
  secret: string | undefined = process.env.NEXTAUTH_SECRET,
  now: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  return new SignJWT({ email: claims.email, name: claims.name, provider: claims.provider })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer(TOKEN_ISSUER)
    .setAudience(API_AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + API_TOKEN_TTL_SECONDS)
    .sign(secretKey(secret))
}

export async function signCollabToken(
  claims: { sub: string; name?: string; docId: string; role: CollabRole },
  secret: string | undefined = process.env.NEXTAUTH_SECRET,
  now: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  return new SignJWT({ name: claims.name, docId: claims.docId, role: claims.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer(TOKEN_ISSUER)
    .setAudience(COLLAB_AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + COLLAB_TOKEN_TTL_SECONDS)
    .sign(secretKey(secret))
}
