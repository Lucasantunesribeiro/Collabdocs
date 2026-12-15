import { describe, expect, it } from 'vitest'
import { RETRYABLE_METHODS, RETRYABLE_STATUS, sanitizeProxyPath } from '../../src/lib/server/proxy-path'

describe('validação de caminho do proxy', () => {
  it('aceita caminhos normais', () => {
    expect(sanitizeProxyPath(['documents'])).toBe('documents')
    expect(sanitizeProxyPath(['documents', 'abc-123', 'versions'])).toBe('documents/abc-123/versions')
    expect(sanitizeProxyPath(['health'])).toBe('health')
  })

  it.each([
    [['..', 'etc']],
    [['documents', '..', 'x']],
    [['http:', '', 'evil.com']],
    [['a.b']],
    [['a%2e%2e']],
    [['a b']],
    [['a?x=1']],
    [['']],
    [[]],
    [['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']],
    [['x'.repeat(129)]],
  ])('rejeita %j', (segments) => {
    expect(sanitizeProxyPath(segments)).toBeNull()
  })

  it('rejeita undefined', () => {
    expect(sanitizeProxyPath(undefined)).toBeNull()
  })

  it('só repete falhas de gateway em métodos idempotentes', () => {
    expect([...RETRYABLE_STATUS].sort()).toEqual([502, 503, 504])
    expect(RETRYABLE_METHODS.has('GET')).toBe(true)
    expect(RETRYABLE_METHODS.has('POST')).toBe(false)
    expect(RETRYABLE_METHODS.has('PATCH')).toBe(false)
  })
})
