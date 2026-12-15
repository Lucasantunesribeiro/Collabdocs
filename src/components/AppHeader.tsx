'use client'

import Link from 'next/link'
import { signOut, useSession } from 'next-auth/react'
import { useTheme } from 'next-themes'
import { useSyncExternalStore, type ReactNode } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { useT } from '@/i18n/provider'
import { LANGS } from '@/i18n/lang'

export function Logo({ href = '/' }: { href?: string }) {
  const { t } = useT()
  return (
    <Link href={href} className="inline-flex min-h-[44px] items-center gap-2 font-display text-lg font-semibold">
      <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-sm font-bold text-accent-fg">C</span>
      <span className="max-[399px]:sr-only">{t('app.name')}</span>
    </Link>
  )
}

const noopSubscribe = () => () => {}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { t } = useT()
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const dark = mounted && resolvedTheme === 'dark'
  return (
    <button type="button" className="btn-icon" aria-label={t('theme.toggle')} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
    </button>
  )
}

export function LangSwitch() {
  const { lang, setLang, t } = useT()
  return (
    <div role="group" aria-label={t('common.language')} className="inline-flex rounded-xl border border-line p-0.5">
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-[40px] min-w-[44px] rounded-[10px] px-2 text-xs font-semibold uppercase transition-colors ${
            lang === l ? 'bg-accent text-accent-fg' : 'text-muted hover:text-ink'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** Cabeçalho comum. `children` aparece ao centro (ex.: título do documento). */
export default function AppHeader({ children, logoHref = '/dashboard' }: { children?: ReactNode; logoHref?: string }) {
  const { data: session } = useSession()
  const { t } = useT()
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1.5 sm:gap-3">
        <Logo href={logoHref} />
        <div className="min-w-0 flex-1">{children}</div>
        <LangSwitch />
        <ThemeToggle />
        {session?.user && (
          <>
            <span className="hidden max-w-[10rem] truncate text-sm text-muted md:inline">{session.user.name}</span>
            <button type="button" className="btn-icon" aria-label={t('common.signOut')} title={t('common.signOut')} onClick={() => signOut({ callbackUrl: '/' })}>
              <LogOut size={20} aria-hidden />
            </button>
          </>
        )}
      </div>
    </header>
  )
}
