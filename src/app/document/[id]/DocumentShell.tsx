'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { AlertCircle, ArrowLeft, Download, FileQuestion, History, Lock, Pencil, Share2, Check, X } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import Dialog from '@/components/Dialog'
import RoleBadge from '@/components/RoleBadge'
import { EditorLoader } from '@/components/editor/EditorLoader'
import type { EditorApi } from '@/components/editor/types'
import ExportPanel from '@/components/document/ExportPanel'
import HistoryPanel from '@/components/document/HistoryPanel'
import SharePanel from '@/components/document/SharePanel'
import { EDITOR_LABELS } from '@/components/document/editorLabels'
import { withStatus } from '@/components/document/utils'
import { useT } from '@/i18n/provider'
import { api, fetchCollabToken, isApiError } from '@/lib/api'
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
    <div className="card mx-auto mt-12 flex max-w-md animate-rise flex-col items-center gap-2 px-6 py-12 text-center">
      {icon}
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted">{body}</p>
      <div className="mt-3 flex gap-2">{children}</div>
    </div>
  )
}

export default function DocumentShell({ id }: { id: string }) {
  const { t, lang } = useT()
  const { data: session } = useSession()
  const [editorApi, setEditorApi] = useState<EditorApi | null>(null)
  const [state, setState] = useState<State>({ status: 'loading' })
  const [panel, setPanel] = useState<Panel>(null)
  const [editing, setEditing] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    setEditorApi(null)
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

  const docId = state.status === 'ready' ? state.doc.id : null
  const getToken = useCallback(async () => {
    if (!docId) throw withStatus('no document', 404)
    try {
      const { token, url } = await fetchCollabToken(docId)
      return { token, url }
    } catch (e) {
      // o editor usa 401/403/404 para decidir o estado "sem permissão"
      throw isApiError(e) ? withStatus(e.message, e.status) : e
    }
  }, [docId])
  const onSave = useCallback(
    async (p: { html: string; yjsState: string; snapshot?: boolean }) => {
      if (!docId) return
      // sem expectedVersion: o CRDT resolve a concorrência
      await api.updateDocument(docId, { content: p.html, yjsState: p.yjsState, snapshot: p.snapshot })
    },
    [docId],
  )
  const editorLabels = useMemo(() => EDITOR_LABELS[lang], [lang])

  const back = (
    <Link href="/dashboard" className="btn-secondary">
      <ArrowLeft size={16} aria-hidden /> {t('doc.back')}
    </Link>
  )

  if (state.status === 'loading') {
    return (
      <>
        <AppHeader />
        <main id="conteudo" className="mx-auto max-w-5xl px-4 py-8" aria-busy="true">
          <h1 className="sr-only">{t('doc.loading')}</h1>
          <p className="sr-only" role="status">{t('doc.loading')}</p>
          <div className="skeleton mb-3 h-5 w-24" aria-hidden />
          <div className="skeleton mb-8 h-10 w-2/3" aria-hidden />
          <div className="skeleton h-[28rem] rounded-2xl" aria-hidden />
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
  const isOwner = doc.role === 'owner'
  const panelTitle = panel === 'share' ? t('doc.share') : panel === 'history' ? t('doc.history') : t('doc.export')

  return (
    <>
      <AppHeader />
      <main id="conteudo" className="mx-auto max-w-5xl px-3 py-6 sm:px-4">
        <Link href="/dashboard" className="mb-2 inline-flex min-h-[44px] items-center gap-1 rounded-lg px-1 text-sm text-muted transition-colors hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> {t('doc.back')}
        </Link>

        <div className="mb-6 flex flex-col gap-3 px-1 sm:flex-row sm:items-start sm:justify-between">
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
                <h1 className="min-w-0 break-words text-[1.75rem] font-bold leading-tight sm:text-4xl">{doc.title || t('doc.untitled')}</h1>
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

          {/* no celular os botões viram só ícone; o texto continua como nome acessível */}
          <div className="flex shrink-0 gap-2">
            <button type="button" className="btn-secondary max-sm:px-3" onClick={() => setPanel('history')}><History size={16} aria-hidden /> <span className="max-sm:sr-only">{t('doc.history')}</span></button>
            <button type="button" className="btn-secondary max-sm:px-3" onClick={() => setPanel('export')}><Download size={16} aria-hidden /> <span className="max-sm:sr-only">{t('doc.export')}</span></button>
            {isOwner && (
              <button type="button" className="btn-primary" onClick={() => setPanel('share')}><Share2 size={16} aria-hidden /> {t('doc.share')}</button>
            )}
          </div>
        </div>

        {session?.user ? (
          <EditorLoader
            key={doc.id}
            docId={doc.id}
            role={doc.role}
            user={{ id: session.user.id, name: session.user.name || session.user.email || '' }}
            initialHtml={doc.content}
            initialYjsState={doc.yjs_state}
            fetchCollabToken={getToken}
            onSave={onSave}
            onReady={setEditorApi}
            labels={editorLabels}
          />
        ) : (
          <div className="card min-h-[360px]" aria-busy="true">
            <p className="sr-only" role="status">{t('doc.sessionLoading')}</p>
            <div className="skeleton m-4 h-80" aria-hidden />
          </div>
        )}
      </main>

      <Dialog open={panel !== null} onClose={() => setPanel(null)} title={panelTitle}>
        {panel === 'share' && isOwner && <SharePanel docId={doc.id} />}
        {panel === 'history' && <HistoryPanel docId={doc.id} role={doc.role} editorApi={editorApi} />}
        {panel === 'export' && <ExportPanel title={doc.title} editorApi={editorApi} />}
        <div className="mt-5 flex justify-end">
          <button type="button" className="btn-secondary" onClick={() => setPanel(null)}>{t('common.close')}</button>
        </div>
      </Dialog>
    </>
  )
}
