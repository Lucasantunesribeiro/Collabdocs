import { describe, expect, it } from 'vitest'
import { GUEST_ANIMALS, createGuestUser, isGuestId } from '../../src/lib/guest'
import { guestProvider } from '../../src/lib/auth'

describe('identidade de visitante', () => {
  it('gera id guest-<uuid> e nome "Visitante <Animal>"', () => {
    const u = createGuestUser('11111111-2222-3333-4444-555555555555', () => 0)
    expect(u.id).toBe('guest-11111111-2222-3333-4444-555555555555')
    expect(u.name).toBe(`Visitante ${GUEST_ANIMALS[0]}`)
    expect(u.email).toMatch(/^guest-11111111@/)
  })

  it('sempre escolhe um animal da lista', () => {
    for (const r of [0, 0.5, 0.999999]) {
      const name = createGuestUser(undefined, () => r).name
      expect(GUEST_ANIMALS.some((a) => name === `Visitante ${a}`)).toBe(true)
    }
  })

  it('ids diferentes a cada chamada', () => {
    expect(createGuestUser().id).not.toBe(createGuestUser().id)
  })

  it('isGuestId', () => {
    expect(isGuestId('guest-abc')).toBe(true)
    expect(isGuestId('12345')).toBe(false)
    expect(isGuestId(undefined)).toBe(false)
  })
})

describe('provedor guest do NextAuth', () => {
  it('tem id "guest" e authorize devolve um visitante', async () => {
    // O next-auth v4 guarda a config do usuário em `options` (o `id` de topo é sempre "credentials").
    const { options } = guestProvider as unknown as { options: { id: string; authorize: () => Promise<{ id: string; name: string }> } }
    expect(options.id).toBe('guest')
    const authorize = options.authorize
    const user = await authorize()
    expect(user.id.startsWith('guest-')).toBe(true)
    expect(user.name.startsWith('Visitante ')).toBe(true)
  })
})
