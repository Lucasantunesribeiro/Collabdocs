export type Lang = 'pt' | 'en'
export const LANGS: readonly Lang[] = ['pt', 'en']
export const DEFAULT_LANG: Lang = 'pt'
export const LANG_COOKIE = 'lang'

export function parseLang(value: string | undefined | null): Lang {
  return value === 'en' || value === 'pt' ? value : DEFAULT_LANG
}

/** Lê o idioma do cookie no navegador (fora do React, p.ex. no cliente de API). */
export function readLangFromDocument(): Lang {
  if (typeof document === 'undefined') return DEFAULT_LANG
  const m = document.cookie.match(/(?:^|;\s*)lang=([^;]+)/)
  return parseLang(m?.[1])
}
