// Estado global leve de "servidor acordando" (plano gratuito dorme).
// Fora do React para o cliente de API poder notificar sem hooks.

export const WAKING_THRESHOLD_MS = 4_000
const WAKING_NOTICE_MS = 6_000

type Listener = () => void
const listeners = new Set<Listener>()
let slowPending = 0
let notice = false
let noticeTimer: ReturnType<typeof setTimeout> | undefined

const emit = () => listeners.forEach((l) => l())

export const subscribeServerStatus = (l: Listener) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export const getWakingSnapshot = () => slowPending > 0 || notice
export const getWakingServerSnapshot = () => false

/** Chamado quando uma requisição passa de 4 s. Devolve a função de término. */
export function markSlowRequest(): () => void {
  slowPending++
  emit()
  let done = false
  return () => {
    if (done) return
    done = true
    slowPending = Math.max(0, slowPending - 1)
    emit()
  }
}

/** Cabeçalho x-collabdocs-retries > 0: o servidor estava acordando. */
export function noteRetries(retries: number) {
  if (retries <= 0) return
  notice = true
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice = false
    emit()
  }, WAKING_NOTICE_MS)
  emit()
}
