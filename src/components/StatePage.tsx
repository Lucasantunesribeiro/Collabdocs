'use client'

import Link from 'next/link'
import { useT } from '@/i18n/provider'

interface Props {
  kind: 'error' | 'notFound'
  digest?: string
  onRetry?: () => void
}

/** Tela de estado global (erro inesperado / 404). Nunca deixa a tela em branco. */
export default function StatePage({ kind, digest, onRetry }: Props) {
  const { t } = useT()
  const isError = kind === 'error'
  return (
    <main id="conteudo" className="paper-grid flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md animate-rise px-6 py-12 text-center" role={isError ? 'alert' : undefined}>
        {/* número grande com o cursor da marca: decorativo, o título abaixo é que informa */}
        <p aria-hidden className="mb-4 font-display text-7xl font-bold leading-none tracking-tight text-ink/90">
          {isError ? '500' : '404'}
          <span className="ml-1 inline-block h-[0.8em] w-1.5 translate-y-[0.06em] animate-blink rounded-sm bg-accent" />
        </p>
        <h1 className="text-2xl font-bold">{t(isError ? 'error.title' : 'notFound.title')}</h1>
        <p className="mt-2 text-sm text-muted">{t(isError ? 'error.body' : 'notFound.body')}</p>
        {digest && <p className="mt-2 text-xs text-muted">{t('error.ref', { digest })}</p>}
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {onRetry && <button type="button" className="btn-primary" onClick={onRetry}>{t('common.retry')}</button>}
          <Link href="/" className="btn-secondary">{t('error.home')}</Link>
        </div>
      </div>
    </main>
  )
}
