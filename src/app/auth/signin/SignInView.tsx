'use client'

import { Check } from 'lucide-react'
import { Logo, LangSwitch, ThemeToggle } from '@/components/AppHeader'
import SignInButtons from '@/components/SignInButtons'
import { useT } from '@/i18n/provider'
import type { DictKey } from '@/i18n/pt'

const POINTS: DictKey[] = ['landing.f1.title', 'landing.f2.title', 'landing.f3.title', 'landing.f4.title']

export default function SignInView({ callbackUrl, autoGuest }: { callbackUrl: string; autoGuest: boolean }) {
  const { t } = useT()
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Painel da marca: só em telas largas, decorativo para quem usa leitor de tela */}
      <aside aria-hidden className="relative hidden overflow-hidden border-r border-white/10 bg-[#16140F] p-12 text-[#F1EDE4] lg:flex lg:flex-col">
        <div className="absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#FF7F5E]/20 blur-3xl" />
        <p className="relative inline-flex w-fit items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-sm text-white/75">
          <span className="h-2 w-2 rounded-full bg-[#FF7F5E]" /> {t('landing.live')}
        </p>
        <div className="relative mt-auto">
          <p className="font-display text-5xl font-bold leading-[1.05] tracking-tight">
            {t('landing.title.a')}{' '}
            <span className="text-[#FF7F5E]">{t('landing.title.b')}</span>
            <span className="ml-1 inline-block h-[0.9em] w-[3px] translate-y-[0.12em] animate-blink bg-[#FF7F5E]" />
          </p>
          <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-3 text-white/75">
            {POINTS.map((k) => (
              <li key={k} className="flex items-center gap-2">
                <Check size={16} className="text-[#FF7F5E]" /> {t(k)}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="paper-grid flex min-h-screen flex-col">
        <header className="flex w-full items-center justify-between gap-2 px-4 py-2 sm:px-8">
          <Logo />
          <div className="flex items-center gap-2"><LangSwitch /><ThemeToggle /></div>
        </header>
        <main id="conteudo" className="flex flex-1 items-center justify-center px-4 pb-16">
          <div className="card w-full max-w-sm animate-rise p-7 shadow-[0_24px_60px_-30px_rgb(var(--shadow)/0.35)] sm:p-9">
            <h1 className="text-[1.75rem] font-bold">{t('signin.title')}</h1>
            <p className="mb-7 mt-2 text-muted">{t('signin.lead')}</p>
            <SignInButtons callbackUrl={callbackUrl} autoGuest={autoGuest} />
          </div>
        </main>
      </div>
    </div>
  )
}
