// Lógica pura dos painéis do documento (testável sem DOM).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Validação leve no cliente; a API é quem decide de verdade. */
export function isValidEmail(value: string): boolean {
  const v = value.trim()
  return v.length > 0 && v.length <= 254 && EMAIL_RE.test(v)
}

export const INVITE_EXPIRY_HOURS = { '24h': 24, '7d': 168 } as const
export type InviteExpiryKey = keyof typeof INVITE_EXPIRY_HOURS

export function buildInviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/invite/${encodeURIComponent(token)}`
}

const PREVIEW_CSS =
  'body{font:16px/1.6 system-ui,sans-serif;margin:0;padding:12px;color:#111;background:#fff;overflow-wrap:anywhere}' +
  'img{max-width:100%;height:auto}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 8px}' +
  'pre{background:#f3f3f3;padding:8px;overflow:auto}blockquote{border-left:3px solid #bbb;margin-left:0;padding-left:12px}'

/**
 * HTML do iframe de pré-visualização. Defesa em profundidade: o iframe é sandbox sem
 * allow-scripts, e a CSP aqui bloqueia script, frames, formulários e conexões.
 */
export function buildPreviewDoc(html: string): string {
  const csp = "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'"
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>${PREVIEW_CSS}</style></head><body>${html}</body></html>`
}

/** Erro com `status`, como o editor espera do fetchCollabToken (401/403/404 = acesso negado). */
export function withStatus(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status })
}
