import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  AwarenessScheduler,
  CLOSE_RATE_LIMITED,
  RATE_LIMITED_MIN_ATTEMPT,
  RECONNECT_CAP_MS,
  STABLE_CONNECTION_MS,
  nextReconnectAttempt,
  reconnectDelay,
} from '../../src/components/editor/collabPacing'

describe('reconnectDelay (backoff exponencial com jitter)', () => {
  it('cresce em dobro a cada tentativa e fica entre metade e o teto', () => {
    expect(reconnectDelay(0, () => 0)).toBe(250)
    expect(reconnectDelay(0, () => 1)).toBe(500)
    expect(reconnectDelay(3, () => 0)).toBe(2000)
    expect(reconnectDelay(3, () => 1)).toBe(4000)
  })

  it('nunca passa do teto, mesmo com muitas tentativas', () => {
    expect(reconnectDelay(50, () => 1)).toBe(RECONNECT_CAP_MS)
    expect(reconnectDelay(50, () => 0)).toBe(RECONNECT_CAP_MS / 2)
  })

  it('o sorteio espalha clientes que caíram juntos', () => {
    const delays = new Set(Array.from({ length: 20 }, () => reconnectDelay(4)))
    expect(delays.size).toBeGreaterThan(1)
  })
})

describe('nextReconnectAttempt', () => {
  it('queda depois de conexão estável recomeça do zero', () => {
    expect(nextReconnectAttempt(5, 1006, STABLE_CONNECTION_MS + 1)).toBe(0)
  })

  it('falhas seguidas (conexão curta ou que nem abriu) aumentam a tentativa', () => {
    expect(nextReconnectAttempt(0, 1006, null)).toBe(1)
    expect(nextReconnectAttempt(1, 1006, 2000)).toBe(2)
  })

  it('4429 pula direto para uma espera de segundos e continua crescendo se repetir', () => {
    expect(nextReconnectAttempt(0, CLOSE_RATE_LIMITED, STABLE_CONNECTION_MS + 1)).toBe(RATE_LIMITED_MIN_ATTEMPT)
    expect(nextReconnectAttempt(RATE_LIMITED_MIN_ATTEMPT, CLOSE_RATE_LIMITED, 500)).toBe(RATE_LIMITED_MIN_ATTEMPT + 1)
    expect(reconnectDelay(RATE_LIMITED_MIN_ATTEMPT, () => 0)).toBeGreaterThanOrEqual(2000)
  })
})

describe('AwarenessScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('cursor andando sem digitar: no máximo 10 mensagens por segundo, e a última posição chega', () => {
    const sent: number[][] = []
    const s = new AwarenessScheduler({ send: (ids) => sent.push(ids) })
    for (let i = 0; i < 100; i++) {
      s.push([1])
      vi.advanceTimersByTime(10)
    }
    vi.advanceTimersByTime(200)
    expect(sent.length).toBeLessThanOrEqual(11)
    expect(sent.length).toBeGreaterThanOrEqual(9)
  })

  it('digitando: ~1 mensagem por tecla no total (documento + cursor)', () => {
    let cursorMsgs = 0
    let lastSendAt = -1
    const s = new AwarenessScheduler({
      send: () => {
        cursorMsgs++
        lastSendAt = Date.now()
      },
    })
    const keys = 30
    let lastPushAt = -1
    // 10 teclas/s durante 3 s; cada tecla = edição do documento + mudança do cursor.
    for (let i = 0; i < keys; i++) {
      s.noteEdit()
      s.push([1])
      lastPushAt = Date.now()
      vi.advanceTimersByTime(100)
    }
    // Parou de digitar: a posição final do cursor sai em até TYPING_IDLE_MS.
    vi.advanceTimersByTime(400)
    expect(lastSendAt).toBeGreaterThanOrEqual(lastPushAt)
    expect(cursorMsgs).toBeLessThanOrEqual(5) // 1 no começo + no máximo 1/s + o final
    expect((keys + cursorMsgs) / keys).toBeLessThanOrEqual(1.2)
  })

  it('junta clientes diferentes que mudaram na mesma janela', () => {
    const sent: number[][] = []
    const s = new AwarenessScheduler({ send: (ids) => sent.push(ids) })
    s.push([1]) // sai na hora
    s.push([2])
    s.push([3, 2])
    vi.advanceTimersByTime(100)
    expect(sent).toEqual([[1], [2, 3]])
  })

  it('dispose cancela o envio pendente', () => {
    const send = vi.fn()
    const s = new AwarenessScheduler({ send })
    s.push([1])
    s.push([2])
    s.dispose()
    vi.advanceTimersByTime(1000)
    s.push([3])
    expect(send).toHaveBeenCalledTimes(1)
  })
})
