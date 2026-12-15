'use client'

import { useEffect, useRef, useState } from 'react'
import { signIn } from 'next-auth/react'
import { Github, Loader2, UserRound } from 'lucide-react'
import { useT } from '@/i18n/provider'

type ProviderId = 'github' | 'google' | 'guest'

/** Hook de login: controla qual provedor está em andamento e o erro de início. */
export function useSignIn(callbackUrl = '/dashboard') {
  const [pending, setPending] = useState<ProviderId | null>(null)
  const [failed, setFailed] = useState(false)

  async function start(id: ProviderId) {
    setPending(id)
    setFailed(false)
    try {
      await signIn(id, { callbackUrl })
    } catch {
      setFailed(true)
      setPending(null)
    }
  }
  return { pending, failed, start }
}

export function GuestButton({ className = 'btn-primary', callbackUrl }: { className?: string; callbackUrl?: string }) {
  const { t } = useT()
  const { pending, start } = useSignIn(callbackUrl)
  return (
    <button type="button" className={className} disabled={pending !== null} onClick={() => start('guest')}>
      {pending === 'guest' ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <UserRound size={18} aria-hidden />}
      {pending === 'guest' ? t('signin.working') : t('landing.cta.guest')}
    </button>
  )
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M21.35 11.1H12v2.9h5.35c-.25 1.45-1.7 4.2-5.35 4.2a6 6 0 0 1 0-12c1.9 0 3.15.8 3.85 1.5l2.6-2.5A9.7 9.7 0 0 0 12 2.3a9.7 9.7 0 1 0 0 19.4c5.6 0 9.3-3.9 9.3-9.5 0-.65-.07-1.15-.15-1.6Z" />
    </svg>
  )
}

export default function SignInButtons({ autoGuest = false, callbackUrl = '/dashboard' }: { autoGuest?: boolean; callbackUrl?: string }) {
  const { t } = useT()
  const { pending, failed, start } = useSignIn(callbackUrl)
  const busy = pending !== null

  // Vindo de /document/demo?demo=1: entra como visitante uma única vez.
  const fired = useRef(false)
  useEffect(() => {
    if (autoGuest && !fired.current) {
      fired.current = true
      void start('guest')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGuest])

  return (
    <div className="flex flex-col gap-3">
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => start('github')}>
        {pending === 'github' ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Github size={18} aria-hidden />}
        {t('signin.github')}
      </button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => start('google')}>
        {pending === 'google' ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <GoogleMark />}
        {t('signin.google')}
      </button>
      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted" aria-hidden>
        <span className="h-px flex-1 bg-line" />{t('signin.or')}<span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" className="btn-primary" disabled={busy} onClick={() => start('guest')}>
        {pending === 'guest' ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <UserRound size={18} aria-hidden />}
        {pending === 'guest' ? t('signin.working') : t('signin.guest')}
      </button>
      <p className="text-center text-sm text-muted">{t('signin.guestNote')}</p>
      {failed && <p role="alert" className="text-center text-sm text-danger">{t('signin.failed')}</p>}
    </div>
  )
}
