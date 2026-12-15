'use client'

import Link from 'next/link'
import { AlertTriangle, Compass } from 'lucide-react'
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
    <main id="conteudo" className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md px-6 py-12 text-center" role={isError ? 'alert' : undefined}>
        {isError ? <AlertTriangle size={32} className="mx-auto mb-3 text-danger" aria-hidden /> : <Compass size={32} className="mx-auto mb-3 text-muted" aria-hidden />}
        <h1 className="text-2xl font-semibold">{t(isError ? 'error.title' : 'notFound.title')}</h1>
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
