'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Copy, Loader2, Trash2 } from 'lucide-react'
import { useT } from '@/i18n/provider'
import { api, isApiError } from '@/lib/api'
import { formatDate } from '@/lib/format'
import type { Collaborator, CreatedInvite, InviteRole, InviteSummary } from '@/types/api'
import ConfirmDialog from './ConfirmDialog'
import { buildInviteUrl, INVITE_EXPIRY_HOURS, isValidEmail, type InviteExpiryKey } from './utils'

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; collaborators: Collaborator[]; invites: InviteSummary[] }

const select = 'input appearance-auto'

export default function SharePanel({ docId }: { docId: string }) {
  const { t, lang } = useT()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [notice, setNotice] = useState('') // anunciado por aria-live
  const [actionError, setActionError] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [emailRole, setEmailRole] = useState<InviteRole>('editor')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const [linkRole, setLinkRole] = useState<InviteRole>('viewer')
  const [expiry, setExpiry] = useState<InviteExpiryKey>('7d')
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<{ invite: CreatedInvite; url: string } | null>(null)
  const [copyMsg, setCopyMsg] = useState('')
  const linkRef = useRef<HTMLInputElement>(null)

  const [removing, setRemoving] = useState<Collaborator | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const fail = useCallback((e: unknown) => setActionError(isApiError(e) ? e.message : t('share.actionError')), [t])

  const reload = useCallback(async () => {
    try {
      const [c, i] = await Promise.all([api.listCollaborators(docId), api.listInvites(docId)])
      setLoad({ status: 'ready', collaborators: c.collaborators, invites: i.invites })
    } catch (e) {
      setLoad({ status: 'error', message: isApiError(e) ? e.message : t('share.loadError') })
    }
    // t muda só com o idioma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId])

  useEffect(() => {
    void reload()
  }, [reload])

  async function onAdd(e: React.FormEvent) {
    e.preventDefault()
    setActionError(null)
    if (!isValidEmail(email)) {
      setEmailError(t('share.emailInvalid'))
      return
    }
    setEmailError(null)
    setAdding(true)
    try {
      await api.addCollaborator(docId, email.trim(), emailRole)
      setEmail('')
      setNotice(t('share.added'))
      await reload()
    } catch (err) {
      fail(err)
    } finally {
      setAdding(false)
    }
  }

  async function onChangeRole(c: Collaborator, role: InviteRole) {
    setActionError(null)
    setBusyId(c.id)
    try {
      const { collaborator } = await api.updateCollaborator(docId, c.id, role)
      setLoad((s) => (s.status === 'ready' ? { ...s, collaborators: s.collaborators.map((x) => (x.id === c.id ? collaborator : x)) } : s))
      setNotice(t('share.roleChanged'))
    } catch (err) {
      fail(err)
    } finally {
      setBusyId(null)
    }
  }

  async function onRemove(c: Collaborator) {
    await api.removeCollaborator(docId, c.id)
    setLoad((s) => (s.status === 'ready' ? { ...s, collaborators: s.collaborators.filter((x) => x.id !== c.id) } : s))
    setNotice(t('share.removed'))
  }

  async function onCreateLink() {
    setActionError(null)
    setCopyMsg('')
    setCreating(true)
    try {
      const { invite } = await api.createInvite(docId, linkRole, INVITE_EXPIRY_HOURS[expiry])
      setCreated({ invite, url: buildInviteUrl(window.location.origin, invite.token) })
      const { invites } = await api.listInvites(docId)
      setLoad((s) => (s.status === 'ready' ? { ...s, invites } : s))
    } catch (err) {
      fail(err)
    } finally {
      setCreating(false)
    }
  }

  async function onCopy() {
    if (!created) return
    try {
      await navigator.clipboard.writeText(created.url)
      setCopyMsg(t('share.copied'))
    } catch {
      linkRef.current?.select()
      setCopyMsg(t('share.copyFailed'))
    }
  }

  async function onRevoke(i: InviteSummary) {
    setActionError(null)
    setBusyId(i.id)
    try {
      await api.revokeInvite(docId, i.id)
      setLoad((s) => (s.status === 'ready' ? { ...s, invites: s.invites.filter((x) => x.id !== i.id) } : s))
      if (created?.invite.id === i.id) setCreated(null)
      setNotice(t('share.revoked'))
    } catch (err) {
      fail(err)
    } finally {
      setBusyId(null)
    }
  }

  if (load.status === 'loading') {
    return (
      <div aria-busy="true">
        <p className="sr-only" role="status">{t('common.loading')}</p>
        <div className="skeleton mb-3 h-12" aria-hidden />
        <div className="skeleton mb-3 h-12" aria-hidden />
        <div className="skeleton h-24" aria-hidden />
      </div>
    )
  }

  if (load.status === 'error') {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
        <AlertCircle size={28} className="text-danger" aria-hidden />
        <p className="text-sm">{load.message}</p>
        <button type="button" className="btn-primary" onClick={() => { setLoad({ status: 'loading' }); void reload() }}>{t('common.retry')}</button>
      </div>
    )
  }

  const who = (c: Collaborator) => c.name || c.email
  const usesLabel = (n: number) => (n === 1 ? t('share.usesOne') : t('share.usesMany', { n }))

  return (
    <div className="flex min-w-0 flex-col gap-7">
      <p role="status" aria-live="polite" className="sr-only">{notice}</p>
      {actionError && <p role="alert" className="rounded-xl border border-line bg-surface2 px-3 py-2 text-sm text-danger">{actionError}</p>}

      <section aria-labelledby="share-people">
        <h3 id="share-people" className="mb-2 text-sm font-semibold">{t('share.collabHeading')}</h3>
        {load.collaborators.length === 0 ? (
          <p className="text-sm text-muted">{t('share.collabEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {load.collaborators.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line px-3 py-2">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-sm font-medium">{who(c)}</p>
                  <p className="break-all text-xs text-muted">
                    {c.name ? c.email : ''}{c.user_id === null ? `${c.name ? ' · ' : ''}${t('share.notJoined')}` : ''}
                  </p>
                </div>
                <select
                  className={`${select} !w-auto`}
                  aria-label={t('share.changeRole', { who: who(c) })}
                  value={c.role}
                  disabled={busyId === c.id}
                  onChange={(e) => void onChangeRole(c, e.target.value as InviteRole)}
                >
                  <option value="editor">{t('role.editor')}</option>
                  <option value="viewer">{t('role.viewer')}</option>
                </select>
                <button type="button" className="btn-icon" aria-label={t('share.remove', { who: who(c) })} onClick={() => setRemoving(c)}>
                  <Trash2 size={18} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => void onAdd(e)} noValidate>
          <label htmlFor="share-email" className="text-sm font-semibold">{t('share.addHeading')}</label>
          <input
            id="share-email"
            type="email"
            inputMode="email"
            autoComplete="off"
            className="input"
            placeholder="nome@exemplo.com"
            aria-label={t('share.emailLabel')}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? 'share-email-err' : undefined}
            value={email}
            maxLength={254}
            onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(null) }}
          />
          {emailError && <p id="share-email-err" role="alert" className="text-sm text-danger">{emailError}</p>}
          <div className="flex gap-2">
            <select className={select} aria-label={t('share.roleLabel')} value={emailRole} onChange={(e) => setEmailRole(e.target.value as InviteRole)}>
              <option value="editor">{t('role.editor')}</option>
              <option value="viewer">{t('role.viewer')}</option>
            </select>
            <button type="submit" className="btn-primary shrink-0" disabled={adding}>
              {adding && <Loader2 size={16} className="animate-spin" aria-hidden />}
              {adding ? t('share.adding') : t('share.add')}
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="share-link">
        <h3 id="share-link" className="mb-2 text-sm font-semibold">{t('share.inviteHeading')}</h3>
        <div className="flex flex-wrap gap-2">
          <select className={`${select} !w-auto flex-1`} aria-label={t('share.roleLabel')} value={linkRole} onChange={(e) => setLinkRole(e.target.value as InviteRole)}>
            <option value="viewer">{t('role.viewer')}</option>
            <option value="editor">{t('role.editor')}</option>
          </select>
          <select className={`${select} !w-auto flex-1`} aria-label={t('share.inviteExpiry')} value={expiry} onChange={(e) => setExpiry(e.target.value as InviteExpiryKey)}>
            <option value="24h">{t('share.expiry24h')}</option>
            <option value="7d">{t('share.expiry7d')}</option>
          </select>
          <button type="button" className="btn-secondary" onClick={() => void onCreateLink()} disabled={creating}>
            {creating && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {creating ? t('share.creating') : t('share.createLink')}
          </button>
        </div>

        {created && (
          <div className="mt-3 rounded-xl border border-line bg-surface2 p-3">
            <label htmlFor="share-link-url" className="text-xs font-semibold">{t('share.linkLabel')}</label>
            <div className="mt-1 flex gap-2">
              <input id="share-link-url" ref={linkRef} readOnly className="input min-w-0" value={created.url} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" className="btn-primary shrink-0" onClick={() => void onCopy()} aria-label={t('share.copy')}>
                <Copy size={16} aria-hidden /> <span className="hidden sm:inline">{t('share.copy')}</span>
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">{t('share.linkOnce')}</p>
            <p role="status" aria-live="polite" className="mt-1 min-h-[1rem] text-xs font-medium">{copyMsg}</p>
          </div>
        )}

        <h3 className="mb-2 mt-5 text-sm font-semibold">{t('share.invitesHeading')}</h3>
        {load.invites.length === 0 ? (
          <p className="text-sm text-muted">{t('share.invitesEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {load.invites.map((i) => {
              const expires = t('share.expiresAt', { date: formatDate(i.expires_at, lang) })
              return (
                <li key={i.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{t(`role.${i.role}`)}</p>
                    <p className="text-xs text-muted">{expires} · {usesLabel(i.uses)}</p>
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    disabled={busyId === i.id}
                    aria-label={t('share.revoke', { role: t(`role.${i.role}`), expires })}
                    onClick={() => void onRevoke(i)}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={removing !== null}
        title={t('share.removeTitle')}
        body={removing ? t('share.removeBody', { who: who(removing) }) : ''}
        confirmLabel={t('share.removeConfirm')}
        danger
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return
          try {
            await onRemove(removing)
          } catch (e) {
            throw new Error(isApiError(e) ? e.message : t('share.actionError'))
          }
        }}
      />
    </div>
  )
}
