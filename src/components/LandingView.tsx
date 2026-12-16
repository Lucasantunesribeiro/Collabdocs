'use client'

import Link from 'next/link'
import { ArrowRight, Download, Github, History, Monitor, Radio, Server, ShieldCheck, UsersRound } from 'lucide-react'
import { LangSwitch, Logo, ThemeToggle } from '@/components/AppHeader'
import { GuestButton } from '@/components/SignInButtons'
import EditorMockup from '@/components/landing/EditorMockup'
import { useT } from '@/i18n/provider'
import type { DictKey } from '@/i18n/pt'

const REPO = 'https://github.com/Lucasantunesribeiro/Collabdocs'

const FEATURES: { icon: typeof UsersRound; title: DictKey; body: DictKey }[] = [
  { icon: UsersRound, title: 'landing.f1.title', body: 'landing.f1.body' },
  { icon: ShieldCheck, title: 'landing.f2.title', body: 'landing.f2.body' },
  { icon: History, title: 'landing.f3.title', body: 'landing.f3.body' },
  { icon: Download, title: 'landing.f4.title', body: 'landing.f4.body' },
]

const STEPS: { title: DictKey; body: DictKey }[] = [
  { title: 'landing.how.1.title', body: 'landing.how.1.body' },
  { title: 'landing.how.2.title', body: 'landing.how.2.body' },
  { title: 'landing.how.3.title', body: 'landing.how.3.body' },
]

// Nomes de tecnologia são nomes próprios: não passam pela tradução.
const STACK: { icon: typeof Monitor; title: DictKey; body: DictKey; tech: string[] }[] = [
  { icon: Monitor, title: 'landing.stack.web.title', body: 'landing.stack.web.body', tech: ['Next.js 15', 'React 19', 'TipTap', 'Tailwind'] },
  { icon: Server, title: 'landing.stack.api.title', body: 'landing.stack.api.body', tech: ['ASP.NET Core', 'EF Core', 'PostgreSQL', 'Render'] },
  { icon: Radio, title: 'landing.stack.rt.title', body: 'landing.stack.rt.body', tech: ['Cloudflare Workers', 'Durable Objects', 'Yjs', 'WebSocket'] },
]

/** Traço de caneta de revisão sob a segunda linha do título. */
function PenStroke() {
  return (
    <svg aria-hidden viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-1.5 left-0 h-3 w-full text-accent sm:-bottom-2.5 sm:h-4">
      <path d="M2 9.5C60 4 140 2.5 298 6.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export default function LandingView() {
  const { t } = useT()
  const navLink = 'hidden min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:text-ink md:inline-flex'

  return (
    <div className="min-h-screen overflow-x-clip">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg">
        {t('a11y.skip')}
      </a>

      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-md">
        <nav aria-label={t('landing.nav.main')} className="mx-auto flex max-w-6xl items-center gap-1 px-4 py-1.5 sm:gap-2">
          <Logo />
          <a href="#recursos" className={`${navLink} ml-4`}>{t('landing.nav.features')}</a>
          <a href="#por-dentro" className={navLink}>{t('landing.nav.stack')}</a>
          <span className="flex-1" />
          <span className="hidden sm:inline-flex"><LangSwitch /></span>
          <ThemeToggle />
          <Link href="/auth/signin" className="btn-secondary">{t('common.signIn')}</Link>
        </nav>
      </header>

      <main id="conteudo">
        {/* Hero */}
        <section className="paper-grid relative border-b border-line">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-4 pb-20 pt-12 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14 lg:pb-28">
            <div className="animate-rise">
              <p className="chip">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:hidden" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
                </span>
                {t('landing.kicker')}
              </p>
              <h1 className="mt-6 text-[2.6rem] font-bold leading-[1.02] sm:text-6xl lg:text-[3.35rem] xl:text-[3.7rem]">
                {t('landing.title.a')}{' '}
                <span className="relative inline-block whitespace-nowrap">
                  {t('landing.title.b')}
                  <PenStroke />
                </span>
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">{t('landing.lead')}</p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <GuestButton className="btn-primary h-12 whitespace-nowrap px-6 text-base" />
                <Link href="/auth/signin" className="btn-secondary h-12 whitespace-nowrap px-6 text-base">
                  {t('landing.cta.signin')}
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted">{t('landing.cta.note')}</p>
            </div>
            <div className="animate-rise [animation-delay:120ms] lg:pl-4">
              <EditorMockup />
            </div>
          </div>
        </section>

        {/* Recursos */}
        <section id="recursos" aria-labelledby="features-title" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:py-24">
            <p className="kicker">{t('landing.features.kicker')}</p>
            <h2 id="features-title" className="mt-3 max-w-2xl text-3xl font-bold sm:text-[2.6rem] sm:leading-[1.1]">{t('landing.features.title')}</h2>
            <p className="mt-4 max-w-xl text-lg text-muted">{t('landing.features.lead')}</p>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2">
              {FEATURES.map(({ icon: Icon, title, body }, i) => (
                <li key={title} className="card group relative overflow-hidden p-7 transition-shadow hover:shadow-[0_18px_40px_-24px_rgb(var(--shadow)/0.4)]">
                  <span className="absolute right-6 top-6 font-mono text-xs text-muted">0{i + 1}</span>
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent transition-transform duration-300 group-hover:-rotate-6">
                    <Icon size={22} aria-hidden />
                  </span>
                  <h3 className="mt-6 text-xl font-semibold">{t(title)}</h3>
                  <p className="mt-2 max-w-md leading-relaxed text-muted">{t(body)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Como testar */}
        <section aria-labelledby="how-title" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:py-24">
            <p className="kicker">{t('landing.how.kicker')}</p>
            <h2 id="how-title" className="mt-3 text-3xl font-bold sm:text-[2.6rem]">{t('landing.how.title')}</h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {STEPS.map(({ title, body }, i) => (
                <li key={title} className="relative border-t-2 border-ink pt-6">
                  <span aria-hidden className="font-display text-5xl font-bold text-accent">{i + 1}</span>
                  <h3 className="mt-3 text-xl font-semibold">{t(title)}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{t(body)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Arquitetura */}
        <section id="por-dentro" aria-labelledby="stack-title" className="scroll-mt-16">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:py-24">
            <p className="kicker">{t('landing.stack.kicker')}</p>
            <h2 id="stack-title" className="mt-3 text-3xl font-bold sm:text-[2.6rem]">{t('landing.stack.title')}</h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{t('landing.stack.body')}</p>
            <ul className="mt-12 grid gap-4 lg:grid-cols-3">
              {STACK.map(({ icon: Icon, title, body, tech }) => (
                <li key={title} className="card flex flex-col p-7">
                  <span className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-bg">
                      <Icon size={20} aria-hidden />
                    </span>
                    <h3 className="text-xl font-semibold">{t(title)}</h3>
                  </span>
                  <p className="mt-4 flex-1 leading-relaxed text-muted">{t(body)}</p>
                  <ul className="mt-6 flex flex-wrap gap-2" aria-label={t(title)}>
                    {tech.map((name) => (
                      <li key={name} className="rounded-md border border-line bg-surface2 px-2 py-1 font-mono text-xs">{name}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Chamada final */}
        <section aria-labelledby="final-title" className="px-4 pb-20 sm:pb-24">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] bg-ink px-6 py-16 text-bg sm:px-14 sm:py-20">
            <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/25 blur-3xl" />
            <h2 id="final-title" className="relative max-w-2xl text-3xl font-bold sm:text-5xl sm:leading-[1.05]">{t('landing.final.title')}</h2>
            <p className="relative mt-4 max-w-lg text-lg text-bg/75">{t('landing.final.body')}</p>
            <div className="relative mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <GuestButton className="btn h-12 bg-bg px-6 text-base text-ink hover:bg-bg/90" />
              <a href={REPO} className="btn h-12 px-6 text-base text-bg ring-1 ring-bg/30 hover:bg-bg/10" rel="noopener noreferrer">
                <Github size={18} aria-hidden /> {t('landing.final.repo')} <ArrowRight size={16} aria-hidden />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center">
          <Logo />
          <p className="sm:ml-4">{t('landing.footer')}</p>
          <span className="flex-1" />
          <span className="sm:hidden"><LangSwitch /></span>
          <a href={REPO} className="inline-flex min-h-[44px] items-center gap-2 hover:text-ink" rel="noopener noreferrer">
            <Github size={16} aria-hidden /> GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}
