'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { AlertCircle, Clock, FilePlus2, FileText, Plus, Search, SearchX } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import ConfirmDeleteDialog from '@/components/ConfirmDeleteDialog'
import CreateDocumentDialog from '@/components/CreateDocumentDialog'
import DocumentCard from '@/components/DocumentCard'
import { useT } from '@/i18n/provider'
import { api, isApiError, messageFor } from '@/lib/api'
import type { DocumentSummary } from '@/types/api'

type Status = 'loading' | 'error' | 'success'

const SEARCH_DEBOUNCE_MS = 300

export function DashboardSkeleton() {
  const { t } = useT()
  return (
    <>
      <AppHeader />
      <main id="conteudo" className="mx-auto max-w-6xl px-4 py-10 sm:py-14" aria-busy="true">
        <h1 className="mb-8 text-4xl font-bold sm:text-5xl">{t('dash.title')}</h1>
        <p className="sr-only" role="status">{t('dash.loadingList')}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => <li key={i} className="skeleton h-44" />)}
        </ul>
      </main>
    </>
  )
}

export default function DashboardView() {
  const { t } = useT()
  const router = useRouter()
  const { data: session } = useSession()
  const isGuest = session?.user?.provider === 'guest'

  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const [docs, setDocs] = useState<DocumentSummary[]>([])
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [seeding, setSeeding] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [toDelete, setToDelete] = useState<DocumentSummary | null>(null)
  const seeded = useRef(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [query])

  useEffect(() => {
    // Espera a sessão para saber se é visitante antes de decidir sobre o seed.
    if (session === undefined) return
    const ctrl = new AbortController()
    let cancelled = false
    async function load() {
      setStatus('loading')
      try {
        let res = await api.listDocuments(debounced, ctrl.signal)
        if (res.documents.length === 0 && !debounced && isGuest && !seeded.current) {
          seeded.current = true
          setSeeding(true)
          await api.seedDemo()
          res = await api.listDocuments('', ctrl.signal)
        }
        if (cancelled) return
        setDocs(res.documents)
        setStatus('success')
      } catch (e) {
        if (cancelled || (e instanceof DOMException && e.name === 'AbortError')) return
        setError(isApiError(e) ? e.message : messageFor('unknown'))
        setStatus('error')
      } finally {
        if (!cancelled) setSeeding(false)
      }
    }
    void load()
    return () => {
      cancelled = true
      ctrl.abort()
    }
  }, [debounced, isGuest, reloadKey, session])

  const rename = useCallback(async (id: string, title: string) => {
    const { document } = await api.updateDocument(id, { title })
    setDocs((list) => list.map((d) => (d.id === id ? { ...d, title: document.title, updated_at: document.updated_at, version: document.version } : d)))
  }, [])

  async function create(title: string) {
    const { document } = await api.createDocument({ title })
    router.push(`/document/${document.id}`)
  }

  async function confirmDelete() {
    if (!toDelete) return
    await api.deleteDocument(toDelete.id)
    setDocs((list) => list.filter((d) => d.id !== toDelete.id))
    setToDelete(null)
  }

  return (
    <>
      <AppHeader />
      <main id="conteudo" className="mx-auto max-w-6xl px-4 py-10 sm:py-14" aria-busy={status === 'loading'}>
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-4xl font-bold sm:text-5xl">{t('dash.title')}</h1>
            {status === 'success' && !debounced && docs.length > 0 && (
              <p className="mt-2 font-mono text-xs uppercase tracking-[0.12em] text-muted">{docs.length === 1 ? t('dash.count1') : t('dash.count', { n: docs.length })}</p>
            )}
          </div>
          <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={18} aria-hidden /> {t('dash.new')}
          </button>
        </div>

        {isGuest && (
          <p className="mb-6 flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
            <Clock size={18} className="mt-px shrink-0 text-warn" aria-hidden />
            <span>{t('dash.guestBanner')}</span>
          </p>
        )}

        <div className="relative mb-8 sm:max-w-sm">
          <label htmlFor="busca" className="sr-only">{t('dash.search')}</label>
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="busca"
            type="search"
            className="input pl-10"
            placeholder={t('dash.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>

        {status === 'loading' && (
          <>
            <p className="sr-only" role="status">{seeding ? t('dash.seeding') : t('dash.loadingList')}</p>
            {seeding && <p className="mb-4 text-sm text-muted" aria-hidden>{t('dash.seeding')}</p>}
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
              {[0, 1, 2].map((i) => <li key={i} className="skeleton h-44" />)}
            </ul>
          </>
        )}

        {status === 'error' && (
          <div role="alert" className="card flex flex-col items-start gap-3 border-danger/30 p-6">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-danger-soft text-danger"><AlertCircle size={22} aria-hidden /></span>
            <h2 className="text-lg font-semibold">{t('dash.errorTitle')}</h2>
            <p className="text-sm text-muted">{error}</p>
            <button type="button" className="btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>{t('common.retry')}</button>
          </div>
        )}

        {status === 'success' && docs.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong px-6 py-16 text-center">
            <span className="mb-2 grid h-14 w-14 place-items-center rounded-2xl bg-surface2 text-muted">
              {debounced ? <SearchX size={28} aria-hidden /> : <FileText size={28} aria-hidden />}
            </span>
            <h2 className="text-xl font-semibold">{debounced ? t('dash.noResultsTitle') : t('dash.emptyTitle')}</h2>
            <p className="max-w-sm text-sm text-muted">{debounced ? t('dash.noResultsBody', { query: debounced }) : t('dash.emptyBody')}</p>
            {!debounced && (
              <button type="button" className="btn-primary mt-3" onClick={() => setCreateOpen(true)}>
                <FilePlus2 size={18} aria-hidden /> {t('dash.new')}
              </button>
            )}
          </div>
        )}

        {status === 'success' && docs.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((d) => <DocumentCard key={d.id} doc={d} onRename={rename} onDelete={setToDelete} />)}
          </ul>
        )}
      </main>

      <CreateDocumentDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreate={create} />
      <ConfirmDeleteDialog title={toDelete?.title ?? null} onClose={() => setToDelete(null)} onConfirm={confirmDelete} />
    </>
  )
}
