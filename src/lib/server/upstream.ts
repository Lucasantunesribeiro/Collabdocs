import { RETRYABLE_METHODS, RETRYABLE_STATUS } from './proxy-path'

export const ATTEMPT_TIMEOUT_MS = 25_000
export const MAX_RETRIES = 2
const BACKOFF_MS = [1_000, 3_000]
// Orçamento total (maxDuration da rota = 60 s).
const TOTAL_BUDGET_MS = 55_000

export interface UpstreamResult {
  response: Response | null
  retries: number
  error?: 'timeout' | 'network'
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function getDotnetApiUrl(): string | null {
  const url = process.env.DOTNET_API_URL || (process.env.NODE_ENV !== 'production' ? 'http://localhost:5000/api' : '')
  return url ? url.replace(/\/+$/, '') : null
}

/** fetch com timeout por tentativa e novas tentativas com backoff (502/503/504 e falha de rede). */
export async function fetchWithRetry(url: string, init: RequestInit & { method: string }): Promise<UpstreamResult> {
  const started = Date.now()
  const canRetry = RETRYABLE_METHODS.has(init.method.toUpperCase())
  let retries = 0
  let lastError: 'timeout' | 'network' = 'network'

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS), cache: 'no-store' })
      if (!RETRYABLE_STATUS.has(response.status) || !canRetry || attempt === MAX_RETRIES) {
        return { response, retries }
      }
      await response.body?.cancel()
    } catch (err) {
      lastError = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError') ? 'timeout' : 'network'
      if (!canRetry || attempt === MAX_RETRIES) return { response: null, retries, error: lastError }
    }
    const wait = BACKOFF_MS[attempt] ?? 3_000
    if (Date.now() - started + wait > TOTAL_BUDGET_MS) return { response: null, retries, error: lastError }
    await sleep(wait)
    retries++
  }
  return { response: null, retries, error: lastError }
}
