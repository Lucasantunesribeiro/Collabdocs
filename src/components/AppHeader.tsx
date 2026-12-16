'use client'

import Link from 'next/link'
import { signOut, useSession } from 'next-auth/react'
import { useTheme } from 'next-themes'
import { useSyncExternalStore, type ReactNode } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { useT } from '@/i18n/provider'
import { LANGS } from '@/i18n/lang'

/** Marca: folha escura com duas linhas de texto e o cursor vermelho de quem está editando. */
export function LogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden focusable="false">
      <rect width="32" height="32" rx="8" className="fill-ink" />
      <rect x="7" y="10" width="13" height="3" rx="1.5" className="fill-bg" />
      <rect x="7" y="17" width="9" height="3" rx="1.5" className="fill-bg" opacity="0.7" />
      <rect x="21.5" y="13" width="2.5" height="12" rx="1.25" className="fill-accent" />
      <path d="M21.5 8.5h5.5a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.5z" className="fill-accent" />
    </svg>
  )
}

export function Logo({ href = '/' }: { href?: string }) {
  const { t } = useT()
  return (
    <Link href={href} className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg font-display text-[1.15rem] font-bold tracking-tight">
      <LogoMark />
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
    <div role="group" aria-label={t('common.language')} className="inline-flex rounded-xl border border-line bg-surface p-0.5">
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-[40px] min-w-[44px] rounded-[10px] px-2 text-xs font-semibold uppercase transition-colors ${
            lang === l ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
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
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1.5 sm:gap-3">
        <Logo href={logoHref} />
        <div className="min-w-0 flex-1">{children}</div>
        <LangSwitch />
        <ThemeToggle />
        {session?.user && (
          <>
            <span className="hidden items-center gap-2 md:inline-flex">
              <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-surface2 text-sm font-semibold ring-1 ring-line">
                {(session.user.name ?? '?').trim().charAt(0).toUpperCase()}
              </span>
              <span className="max-w-[10rem] truncate text-sm text-muted">{session.user.name}</span>
            </span>
            <button type="button" className="btn-icon" aria-label={t('common.signOut')} title={t('common.signOut')} onClick={() => signOut({ callbackUrl: '/' })}>
              <LogOut size={20} aria-hidden />
            </button>
          </>
        )}
      </div>
    </header>
  )
}
