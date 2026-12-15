'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, Download, FileQuestion, History, Lock, Pencil, Share2, Check, X } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import Dialog from '@/components/Dialog'
import RoleBadge from '@/components/RoleBadge'
import { useT } from '@/i18n/provider'
import { api, isApiError } from '@/lib/api'
import type { Document } from '@/types/api'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'forbidden' }
  | { status: 'notfound' }
  | { status: 'ready'; doc: Document }

type Panel = 'share' | 'history' | 'export' | null

function Notice({ icon, title, body, children }: { icon: React.ReactNode; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-2 px-6 py-12 text-center">
      {icon}
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted">{body}</p>
      <div className="mt-3 flex gap-2">{children}</div>
    </div>
  )
}

export default function DocumentShell({ id }: { id: string }) {
  const { t } = useT()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [panel, setPanel] = useState<Panel>(null)
  const [editing, setEditing] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    api
      .getDocument(id)
      .then(({ document }) => !cancelled && setState({ status: 'ready', doc: document }))
      .catch((e: unknown) => {
        if (cancelled) return
        if (isApiError(e) && e.status === 403) setState({ status: 'forbidden' })
        else if (isApiError(e) && e.status === 404) setState({ status: 'notfound' })
        else setState({ status: 'error', message: isApiError(e) ? e.message : t('doc.errorTitle') })
      })
    return () => {
      cancelled = true
    }
    // t muda só com o idioma; recarregar o documento por isso seria desperdício.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey])

  const saveTitle = useCallback(async () => {
    if (state.status !== 'ready') return
    const title = titleDraft.trim()
    if (!title || title === state.doc.title) {
      setEditing(false)
      return
    }
    try {
      const { document } = await api.updateDocument(id, { title })
      setState({ status: 'ready', doc: { ...state.doc, title: document.title, version: document.version, updated_at: document.updated_at } })
      setEditing(false)
      setRenameError(null)
    } catch (e) {
      setRenameError(isApiError(e) ? e.message : t('doc.renameFailed'))
    }
  }, [id, state, t, titleDraft])

  const back = (
    <Link href="/dashboard" className="btn-secondary">
      <ArrowLeft size={16} aria-hidden /> {t('doc.back')}
    </Link>
  )

  if (state.status === 'loading') {
    return (
      <>
        <AppHeader />
        <main id="conteudo" className="mx-auto max-w-4xl px-4 py-8" aria-busy="true">
          <h1 className="sr-only">{t('doc.loading')}</h1>
          <p className="sr-only" role="status">{t('doc.loading')}</p>
          <div className="skeleton mb-6 h-10 w-2/3" aria-hidden />
          <div className="skeleton h-96" aria-hidden />
        </main>
      </>
    )
  }

  if (state.status !== 'ready') {
    return (
      <>
        <AppHeader />
        <main id="conteudo" className="px-4">
          {state.status === 'forbidden' && (
            <Notice icon={<Lock size={30} className="text-warn" aria-hidden />} title={t('doc.forbiddenTitle')} body={t('doc.forbiddenBody')}>{back}</Notice>
          )}
          {state.status === 'notfound' && (
            <Notice icon={<FileQuestion size={30} className="text-muted" aria-hidden />} title={t('doc.notFoundTitle')} body={t('doc.notFoundBody')}>{back}</Notice>
          )}
          {state.status === 'error' && (
            <div role="alert">
              <Notice icon={<AlertCircle size={30} className="text-danger" aria-hidden />} title={t('doc.errorTitle')} body={state.message}>
                <button type="button" className="btn-primary" onClick={() => setReloadKey((k) => k + 1)}>{t('common.retry')}</button>
                {back}
              </Notice>
            </div>
          )}
        </main>
      </>
    )
  }

  const { doc } = state
  const canRename = doc.role !== 'viewer'
  const panelTitle = panel === 'share' ? t('doc.share') : panel === 'history' ? t('doc.history') : t('doc.export')

  return (
    <>
      <AppHeader />
      <main id="conteudo" className="mx-auto max-w-4xl px-4 py-6">
        <Link href="/dashboard" className="mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> {t('doc.back')}
        </Link>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            {editing ? (
              <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); void saveTitle() }}>
                <input
                  autoFocus
                  className="input text-xl font-semibold"
                  aria-label={t('doc.titleLabel')}
                  value={titleDraft}
                  maxLength={200}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(false); setRenameError(null) } }}
                />
                <button type="submit" className="btn-icon" aria-label={t('common.save')}><Check size={18} aria-hidden /></button>
                <button type="button" className="btn-icon" aria-label={t('common.cancel')} onClick={() => { setEditing(false); setRenameError(null) }}><X size={18} aria-hidden /></button>
              </form>
            ) : (
              <div className="flex items-center gap-1">
                <h1 className="min-w-0 break-words text-2xl font-semibold sm:text-3xl">{doc.title || t('doc.untitled')}</h1>
                {canRename && (
                  <button type="button" className="btn-icon shrink-0" aria-label={t('common.rename')} onClick={() => { setTitleDraft(doc.title); setEditing(true) }}>
                    <Pencil size={18} aria-hidden />
                  </button>
                )}
              </div>
            )}
            {renameError && <p role="alert" className="mt-1 text-sm text-danger">{renameError}</p>}
            <div className="mt-2 flex items-center gap-2">
              <RoleBadge role={doc.role} />
              {doc.role === 'viewer' && <span className="text-xs text-muted">{t('doc.readOnly')}</span>}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPanel('share')}><Share2 size={16} aria-hidden /> {t('doc.share')}</button>
            <button type="button" className="btn-secondary" onClick={() => setPanel('history')}><History size={16} aria-hidden /> {t('doc.history')}</button>
            <button type="button" className="btn-secondary" onClick={() => setPanel('export')}><Download size={16} aria-hidden /> {t('doc.export')}</button>
          </div>
        </div>

        {/*
          TODO(editor): montar aqui o editor colaborativo de src/components/editor/CollaborativeEditor.
          Props esperadas: docId, document (content, yjs_state, version), role, user (id, name).
          Token de colaboração: fetchCollabToken(docId) de '@/lib/api'. Textos: useT() de '@/i18n/provider'.
        */}
        <div data-editor-slot className="card min-h-[360px]" />
      </main>

      <Dialog open={panel !== null} onClose={() => setPanel(null)} title={panelTitle}>
        <p className="text-sm text-muted">{t('doc.panelSoon')}</p>
        <div className="mt-5 flex justify-end">
          <button type="button" className="btn-secondary" onClick={() => setPanel(null)}>{t('common.close')}</button>
        </div>
      </Dialog>
    </>
  )
}
