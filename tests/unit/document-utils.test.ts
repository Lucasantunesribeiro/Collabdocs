import { describe, expect, it } from 'vitest'
import { buildInviteUrl, buildPreviewDoc, INVITE_EXPIRY_HOURS, isValidEmail, withStatus } from '@/components/document/utils'

describe('isValidEmail', () => {
  it('aceita e-mails comuns, com espaços nas pontas', () => {
    expect(isValidEmail('ana@exemplo.com')).toBe(true)
    expect(isValidEmail('  ana.silva+x@sub.exemplo.com.br ')).toBe(true)
  })
  it('rejeita vazio, sem arroba, sem domínio e com espaço', () => {
    for (const v of ['', '   ', 'ana', 'ana@', '@x.com', 'ana@x', 'a na@x.com', 'a@b@c.com']) expect(isValidEmail(v)).toBe(false)
  })
  it('rejeita acima de 254 caracteres', () => {
    expect(isValidEmail(`${'a'.repeat(250)}@x.com`)).toBe(false)
  })
})

describe('buildInviteUrl', () => {
  it('monta o link e codifica o token', () => {
    expect(buildInviteUrl('https://app.dev', 'abc')).toBe('https://app.dev/invite/abc')
    expect(buildInviteUrl('https://app.dev/', 'a/b c')).toBe('https://app.dev/invite/a%2Fb%20c')
  })
})

describe('INVITE_EXPIRY_HOURS', () => {
  it('24h e 7d', () => {
    expect(INVITE_EXPIRY_HOURS['24h']).toBe(24)
    expect(INVITE_EXPIRY_HOURS['7d']).toBe(168)
  })
})

describe('buildPreviewDoc', () => {
  it('inclui CSP restritiva e o conteúdo', () => {
    const doc = buildPreviewDoc('<p>oi</p>')
    expect(doc).toContain("default-src 'none'")
    expect(doc).not.toMatch(/script-src/)
    expect(doc).toContain('<p>oi</p>')
  })
})

describe('withStatus', () => {
  it('cria Error com status', () => {
    const e = withStatus('x', 403)
    expect(e).toBeInstanceOf(Error)
    expect(e.status).toBe(403)
  })
})
