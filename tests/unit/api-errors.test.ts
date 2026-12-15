import { describe, expect, it } from 'vitest'
import { toApiError, isApiError, ApiError } from '../../src/lib/api'
import { API_ERROR_MESSAGES, errorKindFromStatus } from '../../src/i18n/api-errors'

describe('mapeamento de erros do cliente de API', () => {
  it.each([
    [0, 'network'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [409, 'conflict'],
    [413, 'tooLarge'],
    [429, 'rateLimited'],
    [500, 'server'],
    [503, 'server'],
  ] as const)('status %i vira %s', (status, kind) => {
    expect(errorKindFromStatus(status)).toBe(kind)
    expect(toApiError(status, null, 'pt').kind).toBe(kind)
  })

  it('cada tipo tem mensagem distinta em português', () => {
    const kinds = [401, 403, 404, 409, 413, 429, 500, 0].map((s) => toApiError(s, null, 'pt').message)
    expect(new Set(kinds).size).toBe(kinds.length)
  })

  it('traduz para inglês quando pedido', () => {
    expect(toApiError(404, null, 'en').message).toBe(API_ERROR_MESSAGES.en.notFound)
  })

  it('usa o code do servidor e mantém a mensagem de validação em 400', () => {
    const err = toApiError(400, { error: 'Título obrigatório', code: 'TITULO_OBRIGATORIO' }, 'pt')
    expect(err.code).toBe('TITULO_OBRIGATORIO')
    expect(err.message).toBe('Título obrigatório')
  })

  it('ignora a mensagem crua do servidor em erros que não são 400', () => {
    expect(toApiError(500, { error: 'stack trace secreto' }, 'pt').message).not.toContain('stack')
  })

  it('isApiError reconhece ApiError', () => {
    expect(isApiError(toApiError(500, null, 'pt'))).toBe(true)
    expect(isApiError(new Error('x'))).toBe(false)
    expect(toApiError(404, null, 'pt')).toBeInstanceOf(ApiError)
  })
})
