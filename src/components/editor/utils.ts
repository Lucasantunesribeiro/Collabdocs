/**
 * Funções puras do editor (sem React, sem DOM). Ficam separadas para serem
 * testadas em ambiente node.
 */
import * as Y from 'yjs'

// ---------------------------------------------------------------- base64

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// ---------------------------------------------------------------- cores

/**
 * Paleta de cursores. Todas as cores têm contraste >= 4,5:1 contra branco
 * (WCAG AA para texto normal), pois a etiqueta do cursor usa texto branco.
 * O teste `editor-utils.test.ts` valida isso.
 */
export const CURSOR_PALETTE = [
  '#B91C1C', // vermelho
  '#C2410C', // laranja
  '#A16207', // âmbar
  '#15803D', // verde
  '#0F766E', // azul-petróleo
  '#0369A1', // azul-céu
  '#1D4ED8', // azul
  '#6D28D9', // violeta
  '#A21CAF', // fúcsia
  '#BE185D', // rosa
  '#475569', // ardósia
  '#166534', // verde-escuro
] as const

/** Cor estável por usuário (hash FNV-1a do id). Mesmo id, mesma cor, sempre. */
export function colorForUser(id: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return CURSOR_PALETTE[h % CURSOR_PALETTE.length]
}

const HEX6 = /^#[0-9a-fA-F]{6}$/

/** Cores vindas de outros clientes (awareness) são dados não confiáveis: vão para CSS. */
export function safeColor(color: unknown, fallback = '#475569'): string {
  return typeof color === 'string' && HEX6.test(color) ? color : fallback
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

// ---------------------------------------------------------------- URLs

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: 'empty' | 'invalid' | 'protocol' | 'too_long' }

const MAX_URL = 2048
const ALLOWED_LINK_PROTOCOLS = ['http:', 'https:', 'mailto:']
// "algo:" que NÃO é host:porta e NÃO é "://" → esquema explícito (javascript:, data:, mailto:, tel:...)
const EXPLICIT_SCHEME = /^[a-z][a-z0-9+.-]*:(?!\/\/|\d)/i
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/

/**
 * Valida e normaliza URL de link. Aceita http, https e mailto.
 * "exemplo.com" vira "https://exemplo.com"; "a@b.com" vira "mailto:a@b.com".
 */
export function validateLinkUrl(raw: string): UrlCheck {
  const value = (raw ?? '').trim()
  if (!value) return { ok: false, reason: 'empty' }
  if (value.length > MAX_URL) return { ok: false, reason: 'too_long' }
  if (/[\s\u0000-\u001f]/.test(value)) return { ok: false, reason: 'invalid' }

  let candidate = value
  if (!EXPLICIT_SCHEME.test(candidate) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    candidate = EMAIL.test(candidate) ? `mailto:${candidate}` : `https://${candidate}`
  }

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (!ALLOWED_LINK_PROTOCOLS.includes(parsed.protocol)) return { ok: false, reason: 'protocol' }
  if (parsed.protocol !== 'mailto:' && !parsed.hostname) return { ok: false, reason: 'invalid' }
  if (parsed.protocol !== 'mailto:' && !parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
    return { ok: false, reason: 'invalid' }
  }
  return { ok: true, url: candidate }
}

/** Usado como `isAllowedUri` do Link do Tiptap (HTML colado/carregado). */
export function isAllowedLinkUri(url: string): boolean {
  try {
    return ALLOWED_LINK_PROTOCOLS.includes(new URL(url, 'https://base.invalid').protocol)
  } catch {
    return false
  }
}

export type ImageCheck =
  | { ok: true; src: string; alt: string }
  | { ok: false; reason: 'empty' | 'invalid' | 'protocol' | 'too_long' | 'alt_required' }

/** Imagem: somente https, sem credenciais na URL, alt obrigatório. */
export function validateImage(rawUrl: string, rawAlt: string): ImageCheck {
  const value = (rawUrl ?? '').trim()
  if (!value) return { ok: false, reason: 'empty' }
  if (value.length > MAX_URL) return { ok: false, reason: 'too_long' }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (parsed.protocol !== 'https:') return { ok: false, reason: 'protocol' }
  if (!parsed.hostname || parsed.username || parsed.password) return { ok: false, reason: 'invalid' }
  const alt = (rawAlt ?? '').trim()
  if (!alt) return { ok: false, reason: 'alt_required' }
  return { ok: true, src: parsed.toString(), alt: alt.slice(0, 300) }
}

// ---------------------------------------------------------------- colaboração

/** `https://x.workers.dev/` -> host `x.workers.dev`, protocolo ws/wss quando explícito. */
export function parseCollabUrl(url: string): { host: string; protocol?: 'ws' | 'wss' } {
  const m = /^([a-z]+):\/\//i.exec(url.trim())
  const scheme = m?.[1].toLowerCase()
  const host = url.trim().replace(/^[a-z]+:\/\//i, '').split('/')[0]
  const protocol = scheme === 'http' || scheme === 'ws' ? 'ws' : scheme === 'https' || scheme === 'wss' ? 'wss' : undefined
  return { host, protocol }
}

/** Códigos de fechamento que significam "não adianta tentar de novo". */
/** 4429 (enxurrada de mensagens) fica de fora de propósito: é transitório, o provider reconecta. */
export function isDeniedCloseCode(code: number | undefined): boolean {
  return code === 1008 || code === 4001 || code === 4003
}

/** Erro do `fetchCollabToken` com `status` (ou "401"/"403"/"404" na mensagem). */
export function isDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const status = (err as { status?: unknown }).status
  if (typeof status === 'number') return status === 401 || status === 403 || status === 404
  const message = (err as { message?: unknown }).message
  return typeof message === 'string' && /\b(401|403|404)\b/.test(message)
}

/** Fragmento vazio: nenhum nó, ou só um parágrafo sem conteúdo (estado inicial do ProseMirror). */
export function isFragmentEmpty(fragment: Y.XmlFragment): boolean {
  if (fragment.length === 0) return true
  if (fragment.length > 1) return false
  const first = fragment.get(0)
  return first instanceof Y.XmlElement && first.nodeName === 'paragraph' && first.length === 0
}

export function shouldSeed(input: {
  fragmentEmpty: boolean
  alreadySeeded: boolean
  initialHtml: string
  canEdit: boolean
}): boolean {
  return input.canEdit && input.fragmentEmpty && !input.alreadySeeded && input.initialHtml.trim().length > 0
}

/** Faz a checagem e a marcação `seeded` numa única transação. Devolve true se este cliente deve aplicar o HTML. */
export function claimSeed(ydoc: Y.Doc, initialHtml: string, canEdit: boolean, field = 'default'): boolean {
  let claimed = false
  ydoc.transact(() => {
    const meta = ydoc.getMap('meta')
    if (
      shouldSeed({
        fragmentEmpty: isFragmentEmpty(ydoc.getXmlFragment(field)),
        alreadySeeded: meta.get('seeded') === true,
        initialHtml,
        canEdit,
      })
    ) {
      meta.set('seeded', true)
      claimed = true
    }
  }, 'seed')
  return claimed
}

export function encodeYjsState(ydoc: Y.Doc): string {
  return bytesToBase64(Y.encodeStateAsUpdate(ydoc))
}

export function slugifyFilename(title: string): string {
  const base = (title || 'documento')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80)
  return base || 'documento'
}
