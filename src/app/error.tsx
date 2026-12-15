'use client'

import { useEffect } from 'react'
import StatePage from '@/components/StatePage'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Ponto único de log do cliente; trocar por Sentry/etc. quando houver.
    console.error('Erro de renderização:', error.digest ?? error.message)
  }, [error])
  return <StatePage kind="error" digest={error.digest} onRetry={reset} />
}
