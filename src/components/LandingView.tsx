'use client'

import Image from 'next/image'
import Link from 'next/link'
import { GitBranch, History, Download, UsersRound, ShieldCheck } from 'lucide-react'
import { LangSwitch, Logo, ThemeToggle } from '@/components/AppHeader'
import { GuestButton } from '@/components/SignInButtons'
import { useT } from '@/i18n/provider'
import type { DictKey } from '@/i18n/pt'

const FEATURES: { icon: typeof GitBranch; title: DictKey; body: DictKey }[] = [
  { icon: UsersRound, title: 'landing.f1.title', body: 'landing.f1.body' },
  { icon: ShieldCheck, title: 'landing.f2.title', body: 'landing.f2.body' },
  { icon: History, title: 'landing.f3.title', body: 'landing.f3.body' },
  { icon: Download, title: 'landing.f4.title', body: 'landing.f4.body' },
]

export default function LandingView() {
  const { t } = useT()
  return (
    <div className="min-h-screen">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        {t('a11y.skip')}
      </a>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2">
        <Logo />
        <nav aria-label="Principal" className="flex items-center gap-2">
          <LangSwitch />
          <ThemeToggle />
          <Link href="/auth/signin" className="btn-secondary">{t('common.signIn')}</Link>
        </nav>
      </header>

      <main id="conteudo">
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:pt-16">
          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-accent">{t('landing.kicker')}</p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] sm:text-6xl">{t('landing.title')}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">{t('landing.lead')}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <GuestButton />
            <Link href="/auth/signin" className="btn-secondary">{t('landing.cta.signin')}</Link>
          </div>
          <p className="mt-3 text-sm text-muted">{t('landing.cta.note')}</p>
        </section>

        <section aria-labelledby="demo-title" className="mx-auto max-w-6xl px-4 pb-16">
          <h2 id="demo-title" className="sr-only">{t('landing.demo.title')}</h2>
          {/* Dimensões fixas: reserva o espaço e evita CLS. O GIF será gravado depois. */}
          <figure className="overflow-hidden rounded-2xl border border-line bg-surface2">
            <div className="aspect-video w-full">
              <Image
                src="/demo/colaboracao.gif"
                alt={t('landing.demo.alt')}
                width={1280}
                height={720}
                unoptimized
                priority
                className="h-full w-full object-cover"
              />
            </div>
            <figcaption className="border-t border-line px-4 py-3 text-sm text-muted">{t('landing.demo.caption')}</figcaption>
          </figure>
        </section>

        <section aria-labelledby="features-title" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 id="features-title" className="text-3xl font-semibold">{t('landing.features.title')}</h2>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <li key={title}>
                  <Icon size={22} className="mb-3 text-accent" aria-hidden />
                  <h3 className="text-lg font-semibold">{t(title)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{t(body)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="stack-title" className="mx-auto max-w-6xl px-4 py-16">
          <h2 id="stack-title" className="flex items-center gap-2 text-2xl font-semibold">
            <GitBranch size={22} className="text-accent" aria-hidden /> {t('landing.stack.title')}
          </h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted">{t('landing.stack.body')}</p>
        </section>
      </main>

      <footer className="border-t border-line px-4 py-6 text-center text-sm text-muted">{t('landing.footer')}</footer>
    </div>
  )
}
