'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { en } from './en'
import { pt, type Dict, type DictKey } from './pt'
import { LANG_COOKIE, type Lang } from './lang'

const DICTS: Record<Lang, Dict> = { pt, en }

export type TFunction = (key: DictKey, vars?: Record<string, string | number>) => string

interface I18nValue {
  lang: Lang
  t: TFunction
  setLang: (lang: Lang) => void
}

const I18nContext = createContext<I18nValue | null>(null)

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
}

export function I18nProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const router = useRouter()

  const setLang = useCallback(
    (next: Lang) => {
      document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
      document.documentElement.lang = next === 'pt' ? 'pt-BR' : 'en'
      setLangState(next)
      router.refresh() // re-renderiza componentes de servidor com o novo cookie
    },
    [router],
  )

  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t: (key, vars) => interpolate(DICTS[lang][key], vars) }),
    [lang, setLang],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** Hook de tradução. Uso: const { t, lang } = useT(); t('dash.title'). */
export function useT(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useT precisa estar dentro de <I18nProvider>')
  return ctx
}
