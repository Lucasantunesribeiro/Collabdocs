/**
 * Ritmo das mensagens do cliente de colaboração: quanto esperar antes de reconectar
 * e quantas vezes por segundo mandar o cursor (awareness).
 * Sem dependência de React/DOM para ser testável com timers falsos.
 */

/** Código que o Worker usa ao cortar uma conexão por excesso de mensagens (workers/collaboration/limits.ts). */
export const CLOSE_RATE_LIMITED = 4429

export const RECONNECT_BASE_MS = 500
export const RECONNECT_CAP_MS = 30_000
/** Conexão que durou mais que a janela do limite (10 s) zera o backoff. */
export const STABLE_CONNECTION_MS = 10_000
/** Depois de um 4429 o servidor pediu calma: começa nesta tentativa (espera de 2 a 4 s). */
export const RATE_LIMITED_MIN_ATTEMPT = 3

/**
 * Atraso antes da próxima tentativa: backoff exponencial com "equal jitter".
 * Metade é fixa (pausa mínima garantida) e metade é sorteada (clientes que caíram
 * juntos não voltam todos no mesmo milissegundo).
 */
export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(RECONNECT_CAP_MS, RECONNECT_BASE_MS * 2 ** Math.max(0, attempt))
  return Math.round(ceiling / 2 + random() * (ceiling / 2))
}

/**
 * Número da próxima tentativa depois de um fechamento.
 * `openForMs` é quanto a conexão ficou aberta (null se nem chegou a abrir).
 */
export function nextReconnectAttempt(prev: number, code: number | undefined, openForMs: number | null): number {
  const stable = openForMs !== null && openForMs >= STABLE_CONNECTION_MS
  const next = stable ? 0 : prev + 1
  return code === CLOSE_RATE_LIMITED ? Math.max(next, RATE_LIMITED_MIN_ATTEMPT) : next
}

/** Cursor parado ou andando com setas/clique: no máximo 10 mensagens por segundo. */
export const AWARENESS_MIN_INTERVAL_MS = 100
/** Enquanto a pessoa digita: no máximo 1 por segundo. */
export const AWARENESS_TYPING_INTERVAL_MS = 1000
/** Sem edição local há este tempo = parou de digitar. */
export const TYPING_IDLE_MS = 300

export interface AwarenessSchedulerOptions {
  send: (clientIds: number[]) => void
  now?: () => number
}

/**
 * Junta mudanças de awareness e as envia em ritmo controlado.
 *
 * Cada tecla gera uma atualização do documento E uma do cursor. Enquanto a pessoa
 * digita, o cursor remoto já acompanha o texto sozinho (a posição é relativa ao
 * conteúdo), então seguramos o envio do cursor até ela parar (ou 1 s no máximo).
 * Resultado: ~1 mensagem por tecla em vez de 2. Fora da digitação, o limite é 10/s.
 */
export class AwarenessScheduler {
  private readonly now: () => number
  private readonly pending = new Set<number>()
  private lastSent = Number.NEGATIVE_INFINITY
  private lastEdit = Number.NEGATIVE_INFINITY
  private timer: ReturnType<typeof setTimeout> | null = null
  private disposed = false

  constructor(private readonly opts: AwarenessSchedulerOptions) {
    this.now = opts.now ?? Date.now
  }

  /** Chame a cada edição LOCAL do documento. */
  noteEdit(): void {
    this.lastEdit = this.now()
  }

  /** Chame a cada mudança de awareness (ids dos clientes que mudaram). */
  push(clientIds: number[]): void {
    if (this.disposed) return
    for (const id of clientIds) this.pending.add(id)
    if (this.timer === null) this.flush()
  }

  dispose(): void {
    this.disposed = true
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.pending.clear()
  }

  private flush = (): void => {
    this.timer = null
    if (this.disposed || this.pending.size === 0) return
    const t = this.now()
    const typing = t - this.lastEdit < TYPING_IDLE_MS
    const due = typing
      ? Math.min(this.lastSent + AWARENESS_TYPING_INTERVAL_MS, this.lastEdit + TYPING_IDLE_MS)
      : this.lastSent + AWARENESS_MIN_INTERVAL_MS
    if (due > t) {
      this.timer = setTimeout(this.flush, due - t)
      return
    }
    const ids = [...this.pending]
    this.pending.clear()
    this.lastSent = t
    this.opts.send(ids)
  }
}
