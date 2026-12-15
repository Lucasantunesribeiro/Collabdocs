// Identidade de visitante (contrato seção 1). Função pura, testável.
export const GUEST_ANIMALS = [
  'Capivara', 'Tucano', 'Onça', 'Arara', 'Boto', 'Tamanduá', 'Mico-leão', 'Jaguatirica',
  'Preguiça', 'Quati', 'Lobo-guará', 'Tatu', 'Sabiá', 'Ararajuba', 'Peixe-boi', 'Gambá',
] as const

export interface GuestUser {
  id: string
  name: string
  email: string
}

export function createGuestUser(
  uuid: string = crypto.randomUUID(),
  random: () => number = Math.random,
): GuestUser {
  const animal = GUEST_ANIMALS[Math.floor(random() * GUEST_ANIMALS.length)]
  return {
    id: `guest-${uuid}`,
    name: `Visitante ${animal}`,
    email: `guest-${uuid.slice(0, 8)}@visitante.collabdocs.invalid`,
  }
}

export const isGuestId = (id: string | undefined | null): boolean => !!id && id.startsWith('guest-')
