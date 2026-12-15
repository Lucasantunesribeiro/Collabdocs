/**
 * Agenda salvamentos: debounce depois de mudança local, espera máxima,
 * flush imediato e nova tentativa com backoff exponencial em caso de erro.
 * Sem dependência de React/DOM para ser testável com timers falsos.
 */
export type SchedulerState = 'pending' | 'saving' | 'saved' | 'error'

export interface SaveSchedulerOptions {
  save: () => Promise<void>
  onState: (state: SchedulerState) => void
  debounceMs?: number
  maxWaitMs?: number
  retryBaseMs?: number
  retryMaxMs?: number
  now?: () => number
}

export class SaveScheduler {
  private readonly debounceMs: number
  private readonly maxWaitMs: number
  private readonly retryBaseMs: number
  private readonly retryMaxMs: number
  private readonly now: () => number

  private dirty = false
  private saving = false
  private firstDirtyAt: number | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private failures = 0
  private disposed = false
  private current: Promise<boolean> | null = null

  constructor(private readonly opts: SaveSchedulerOptions) {
    this.debounceMs = opts.debounceMs ?? 3000
    this.maxWaitMs = opts.maxWaitMs ?? 15000
    this.retryBaseMs = opts.retryBaseMs ?? 2000
    this.retryMaxMs = opts.retryMaxMs ?? 60000
    this.now = opts.now ?? Date.now
  }

  get isDirty(): boolean {
    return this.dirty
  }

  /** Chame a cada mudança LOCAL. */
  markDirty(): void {
    if (this.disposed) return
    this.dirty = true
    const now = this.now()
    if (this.firstDirtyAt === null) this.firstDirtyAt = now
    if (this.saving) return // ao terminar, reagenda
    if (this.failures > 0) return // em backoff: o timer de retry já existe
    const waited = now - this.firstDirtyAt
    const delay = Math.max(0, Math.min(this.debounceMs, this.maxWaitMs - waited))
    this.arm(delay)
    this.opts.onState('pending')
  }

  /**
   * Salva já (pagehide, restauração). Devolve true se terminou salvo.
   * `force` salva mesmo sem mudança pendente.
   */
  flush(force = false): Promise<boolean> {
    if (this.disposed) return Promise.resolve(false)
    if (force) this.dirty = true
    if (!this.dirty && !this.saving) return Promise.resolve(true)
    return this.run()
  }

  dispose(): void {
    this.disposed = true
    this.clear()
  }

  private arm(delay: number): void {
    this.clear()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.run()
    }, delay)
  }

  private clear(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private run(): Promise<boolean> {
    if (this.current) {
      // já salvando: espera e, se ficou sujo de novo, o finally reagenda
      return this.current.then(() => (this.dirty ? this.run() : true))
    }
    this.clear()
    this.current = this.doSave().finally(() => {
      this.current = null
    })
    return this.current
  }

  private async doSave(): Promise<boolean> {
    this.dirty = false
    this.firstDirtyAt = null
    this.saving = true
    this.opts.onState('saving')
    try {
      await this.opts.save()
      this.failures = 0
      this.saving = false
      if (this.disposed) return true
      if (this.dirty) {
        // mudou durante o salvamento
        this.firstDirtyAt = this.now()
        this.arm(this.debounceMs)
        this.opts.onState('pending')
      } else {
        this.opts.onState('saved')
      }
      return true
    } catch {
      this.saving = false
      this.dirty = true
      this.failures++
      if (this.firstDirtyAt === null) this.firstDirtyAt = this.now()
      if (!this.disposed) {
        const delay = Math.min(this.retryMaxMs, this.retryBaseMs * 2 ** (this.failures - 1))
        this.timer = setTimeout(() => {
          this.timer = null
          void this.run()
        }, delay)
        this.opts.onState('error')
      }
      return false
    }
  }
}
