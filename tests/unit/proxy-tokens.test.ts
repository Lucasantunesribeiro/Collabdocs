import { describe, expect, it } from 'vitest'
import { jwtVerify } from 'jose'
import {
  API_AUDIENCE, API_TOKEN_TTL_SECONDS, COLLAB_AUDIENCE, COLLAB_TOKEN_TTL_SECONDS, TOKEN_ISSUER,
  signApiToken, signCollabToken,
} from '../../src/lib/server/tokens'

const SECRET = 'segredo-de-teste-com-mais-de-trinta-e-dois-caracteres'
const key = new TextEncoder().encode(SECRET)
const NOW = 1_800_000_000

describe('assinatura do token da API', () => {
  it('emite HS256 com iss, aud e expiração de 5 minutos', async () => {
    const token = await signApiToken({ sub: 'u1', email: 'a@b.c', name: 'Ana', provider: 'github' }, SECRET, NOW)
    const { payload, protectedHeader } = await jwtVerify(token, key, {
      issuer: TOKEN_ISSUER, audience: API_AUDIENCE, currentDate: new Date((NOW + 10) * 1000),
    })
    expect(protectedHeader.alg).toBe('HS256')
    expect(payload.sub).toBe('u1')
    expect(payload.provider).toBe('github')
    expect(payload.exp).toBe(NOW + API_TOKEN_TTL_SECONDS)
    expect(API_TOKEN_TTL_SECONDS).toBe(300)
  })

  it('expira depois do prazo', async () => {
    const token = await signApiToken({ sub: 'u1' }, SECRET, NOW)
    await expect(
      jwtVerify(token, key, { currentDate: new Date((NOW + API_TOKEN_TTL_SECONDS + 5) * 1000) }),
    ).rejects.toThrow()
  })

  it('rejeita audiência errada', async () => {
    const token = await signApiToken({ sub: 'u1' }, SECRET, NOW)
    await expect(
      jwtVerify(token, key, { audience: COLLAB_AUDIENCE, currentDate: new Date((NOW + 1) * 1000) }),
    ).rejects.toThrow()
  })

  it('recusa segredo ausente ou curto', async () => {
    await expect(signApiToken({ sub: 'u1' }, undefined, NOW)).rejects.toThrow()
    await expect(signApiToken({ sub: 'u1' }, 'curto', NOW)).rejects.toThrow()
  })
})

describe('assinatura do token de colaboração', () => {
  it('carrega docId e role, aud collab, 10 minutos', async () => {
    const token = await signCollabToken({ sub: 'u1', name: 'Ana', docId: 'doc-1', role: 'editor' }, SECRET, NOW)
    const { payload } = await jwtVerify(token, key, {
      issuer: TOKEN_ISSUER, audience: COLLAB_AUDIENCE, currentDate: new Date((NOW + 1) * 1000),
    })
    expect(payload.docId).toBe('doc-1')
    expect(payload.role).toBe('editor')
    expect(payload.exp).toBe(NOW + COLLAB_TOKEN_TTL_SECONDS)
  })
})
