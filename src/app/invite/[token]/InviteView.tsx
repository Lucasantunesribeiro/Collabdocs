'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, Loader2, MailOpen } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useT } from '@/i18n/provider'
import { api, isApiError } from '@/lib/api'
import { formatDate } from '@/lib/format'
import type { InvitePreview } from '@/types/api'

type State =
  | { status: 'loading' }
  | { status: 'invalid' }
  | { status: 'error'; message: string }
  | { status: 'ready'; invite: InvitePreview }

export default function InviteView({ token }: { token: string }) {
  const { t, lang } = useT()
  const router = useRouter()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [accepting, setAccepting] = useState(false)
  const [acceptError, setAcceptError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    api
      .getInvite(token)
      .then((invite) => !cancelled && setState({ status: 'ready', invite }))
      .catch((e: unknown) => {
        if (cancelled) return
        if (isApiError(e) && (e.status === 404 || e.status === 410)) setState({ status: 'invalid' })
        else setState({ status: 'error', message: isApiError(e) ? e.message : t('invite.invalidBody') })
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, reloadKey])

  async function accept() {
    setAccepting(true)
    setAcceptError(null)
    try {
      const res = await api.acceptInvite(token)
      router.replace(`/document/${res.document_id}`)
    } catch (e) {
      setAcceptError(isApiError(e) ? e.message : t('invite.invalidBody'))
      setAccepting(false)
    }
  }

  return (
    <>
      <AppHeader />
      <main id="conteudo" className="px-4 py-10" aria-busy={state.status === 'loading'}>
        <div className="card mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center">
          {state.status === 'loading' && (
            <>
              <h1 className="sr-only">{t('invite.title')}</h1>
              <div className="skeleton h-6 w-3/4" aria-hidden />
              <div className="skeleton h-10 w-1/2" aria-hidden />
              <p role="status" className="sr-only">{t('common.loading')}</p>
            </>
          )}

          {state.status === 'invalid' && (
            <>
              <AlertCircle size={30} className="text-warn" aria-hidden />
              <h1 className="text-xl font-semibold">{t('invite.invalidTitle')}</h1>
              <p className="text-sm text-muted">{t('invite.invalidBody')}</p>
              <Link href="/dashboard" className="btn-secondary mt-2">{t('doc.back')}</Link>
            </>
          )}

          {state.status === 'error' && (
            <div role="alert" className="flex flex-col items-center gap-3">
              <AlertCircle size={30} className="text-danger" aria-hidden />
              <h1 className="text-xl font-semibold">{t('invite.title')}</h1>
              <p className="text-sm text-muted">{state.message}</p>
              <button type="button" className="btn-primary" onClick={() => setReloadKey((k) => k + 1)}>{t('common.retry')}</button>
            </div>
          )}

          {state.status === 'ready' && (
            <>
              <MailOpen size={30} className="text-accent" aria-hidden />
              <h1 className="text-xl font-semibold">{t('invite.title')}</h1>
              <p className="text-sm text-muted">
                {t('invite.lead', {
                  owner: state.invite.owner_name,
                  role: t(state.invite.role === 'editor' ? 'invite.asEditor' : 'invite.asViewer'),
                })}
              </p>
              <p className="break-words font-display text-2xl font-semibold">{state.invite.document_title}</p>
              <p className="text-xs text-muted">{t('invite.expires', { date: formatDate(state.invite.expires_at, lang) })}</p>
              {acceptError && <p role="alert" className="text-sm text-danger">{acceptError}</p>}
              <button type="button" className="btn-primary mt-2" onClick={accept} disabled={accepting}>
                {accepting && <Loader2 size={16} className="animate-spin" aria-hidden />}
                {accepting ? t('invite.accepting') : t('invite.accept')}
              </button>
            </>
          )}
        </div>
      </main>
    </>
  )
}
