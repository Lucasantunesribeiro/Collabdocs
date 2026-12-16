'use client'

import type { ReactNode } from 'react'
import { Bold, Check, FileText, Heading2, History, Italic, Link2, List, ListChecks, Redo2, Undo2, UserPlus } from 'lucide-react'
import { useT } from '@/i18n/provider'

// Mesmas cores do CURSOR_PALETTE do editor real (src/components/editor/utils.ts).
const ANA = '#1D4ED8'
const BRUNO = '#15803D'
const YOU = '#C2410C'

/** Cursor remoto com etiqueta de nome, igual ao `.cd-caret` do editor. */
function Caret({ color, name, blink }: { color: string; name: string; blink?: boolean }) {
  return (
    <span className="relative mx-[-1px] inline-block h-[1.2em] w-0 align-text-bottom">
      <span className={`absolute inset-y-0 left-0 w-[2px] rounded-full ${blink ? 'animate-blink' : ''}`} style={{ background: color }} />
      <span
        className="absolute bottom-full left-[-1px] mb-px whitespace-nowrap rounded-[4px] rounded-bl-none px-1 font-sans text-[10px] font-semibold leading-[14px] text-white"
        style={{ background: color }}
      >
        {name}
      </span>
    </span>
  )
}

function Avatar({ color, letter }: { color: string; letter: string }) {
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full text-xs font-semibold text-white ring-2 ring-surface" style={{ background: color }}>
      {letter}
    </span>
  )
}

function Floating({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`absolute z-10 hidden items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium shadow-[0_12px_32px_-12px_rgb(var(--shadow)/0.35)] md:flex ${className}`}>
      {children}
    </div>
  )
}

/**
 * Editor ilustrado em HTML/CSS: substitui o GIF que nunca existiu.
 * Decorativo para leitores de tela (aria-hidden); a legenda descreve a cena.
 */
export default function EditorMockup() {
  const { t } = useT()
  const tool = 'grid h-8 w-8 place-items-center rounded-md'
  return (
    <figure className="relative">
      <div aria-hidden className="overflow-hidden rounded-2xl border border-line-strong/60 bg-surface shadow-[0_40px_80px_-32px_rgb(var(--shadow)/0.45),0_2px_6px_rgb(var(--shadow)/0.06)]">
        {/* Barra do documento */}
        <div className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
          <FileText size={18} className="shrink-0 text-muted" />
          <span className="min-w-0 truncate font-display text-[15px] font-semibold">{t('landing.mock.title')}</span>
          <span className="ml-auto flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs text-muted sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-ok" /> {t('landing.mock.connected')}
            </span>
            <span className="flex -space-x-2">
              <Avatar color={ANA} letter="A" />
              <Avatar color={BRUNO} letter="B" />
              <Avatar color={YOU} letter={t('landing.mock.you').charAt(0)} />
            </span>
          </span>
        </div>
        {/* Barra de formatação */}
        <div className="flex items-center gap-0.5 border-b border-line bg-surface2/60 px-3 py-1.5 text-muted sm:px-4">
          <span className={tool}><Undo2 size={16} /></span>
          <span className={`${tool} opacity-40`}><Redo2 size={16} /></span>
          <span className="mx-1.5 h-5 w-px bg-line-strong/60" />
          <span className={`${tool} bg-accent-soft text-accent`}><Heading2 size={16} /></span>
          <span className={tool}><Bold size={16} /></span>
          <span className={tool}><Italic size={16} /></span>
          <span className="mx-1.5 hidden h-5 w-px bg-line-strong/60 sm:block" />
          <span className={`${tool} hidden sm:grid`}><List size={16} /></span>
          <span className={`${tool} hidden sm:grid`}><ListChecks size={16} /></span>
          <span className={`${tool} hidden sm:grid`}><Link2 size={16} /></span>
          <span className="ml-auto hidden rounded-full bg-surface px-2.5 py-1 font-mono text-[11px] text-muted ring-1 ring-line sm:inline">{t('landing.mock.editing')}</span>
        </div>
        {/* Página */}
        <div className="px-5 pb-10 pt-7 text-[15px] leading-8 sm:px-12 sm:pb-14 sm:pt-10 sm:text-base">
          <h3 className="font-display text-2xl font-bold sm:text-[28px]">{t('landing.mock.h')}</h3>
          <p className="mt-3">
            <span style={{ background: `${ANA}24` }}>{t('landing.mock.p1')}</span>
            <Caret color={ANA} name="Ana" />
          </p>
          <p className="mt-3 text-ink/85">
            {t('landing.mock.p2').slice(0, 42)}
            <Caret color={BRUNO} name="Bruno" />
            {t('landing.mock.p2').slice(42)}
          </p>
          <ul className="mt-4 space-y-4 text-[15px]">
            <li className="flex items-center gap-2.5">
              <span className="grid h-[18px] w-[18px] place-items-center rounded-[5px] bg-ink text-bg"><Check size={12} strokeWidth={3} /></span>
              <span className="text-muted line-through">{t('landing.mock.task')}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-[18px] w-[18px] rounded-[5px] border-[1.5px] border-line-strong" />
              {/* Digitação simulada: o texto se revela e o cursor anda junto */}
              <span className="relative inline-block whitespace-nowrap">
                <span className="animate-reveal">{t('landing.mock.typing')}</span>
                <span className="absolute inset-y-0 left-0 w-full animate-caret-slide">
                  <span className="absolute right-0 top-0"><Caret color={YOU} name={t('landing.mock.you')} blink /></span>
                </span>
              </span>
            </li>
          </ul>
        </div>
      </div>

      <Floating className="-bottom-6 -left-4 animate-float lg:-left-8">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-ok-soft text-ok"><History size={16} aria-hidden /></span>
        <span aria-hidden>{t('landing.mock.saved')}</span>
      </Floating>
      <Floating className="-top-14 right-6 animate-float [animation-delay:-3s]">
        <span className="grid h-7 w-7 place-items-center rounded-lg text-white" style={{ background: BRUNO }}><UserPlus size={16} aria-hidden /></span>
        <span aria-hidden>{t('landing.mock.joined')}</span>
      </Floating>
      <figcaption className="sr-only">{t('landing.mock.desc')}</figcaption>
    </figure>
  )
}
