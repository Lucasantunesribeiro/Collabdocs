const PATH_RE = /^[a-zA-Z0-9/_-]+$/

/**
 * Valida e normaliza os segmentos do caminho recebido pelo proxy.
 * Devolve o caminho (ex.: "documents/abc/versions") ou null se for inválido.
 * Sem pontos nem barras duplicadas: bloqueia "..", esquemas e SSRF por caminho.
 */
export function sanitizeProxyPath(segments: string[] | undefined): string | null {
  if (!segments || segments.length === 0 || segments.length > 8) return null
  if (segments.some((s) => s.length === 0 || s.length > 128)) return null
  const joined = segments.join('/')
  return PATH_RE.test(joined) ? joined : null
}

export const RETRYABLE_STATUS = new Set([502, 503, 504])
// Métodos idempotentes: repetir não duplica efeito.
export const RETRYABLE_METHODS = new Set(['GET', 'HEAD', 'PUT', 'DELETE'])
