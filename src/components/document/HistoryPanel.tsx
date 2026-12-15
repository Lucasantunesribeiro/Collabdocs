'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Eye, History, Loader2, RotateCcw, X } from 'lucide-react'
import type { EditorApi } from '@/components/editor/types'
import { useT } from '@/i18n/provider'
import { api, isApiError } from '@/lib/api'
import { formatDate } from '@/lib/format'
import type { Role, Version, VersionSummary } from '@/types/api'
import ConfirmDialog from './ConfirmDialog'
import { buildPreviewDoc } from './utils'

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; versions: VersionSummary[] }

type Preview =
  | { status: 'loading'; summary: VersionSummary }
  | { status: 'error'; summary: VersionSummary }
  | { status: 'ready'; summary: VersionSummary; version: Version }

interface Props {
  docId: string
  role: Role
  editorApi: EditorApi | null
}

export default function HistoryPanel({ docId, role, editorApi }: Props) {
  const { t, lang } = useT()
  const canWrite = role !== 'viewer'
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [label, setLabel] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [restoring, setRestoring] = useState(false)

  const reload = useCallback(async () => {
    try {
      const { versions } = await api.listVersions(docId)
      setLoad({ status: 'ready', versions })
    } catch (e) {
      setLoad({ status: 'error', message: isApiError(e) ? e.message : t('hist.loadError') })
    }
    // t muda só com o idioma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId])

  useEffect(() => {
    void reload()
  }, [reload])

  async function onSaveNow(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await api.createVersion(docId, label.trim() || undefined)
      setLabel('')
      setNotice(t('hist.saved'))
      await reload()
    } catch (err) {
      setError(isApiError(err) ? err.message : t('share.actionError'))
    } finally {
      setSaving(false)
    }
  }

  async function openPreview(summary: VersionSummary) {
    setError(null)
    setPreview({ status: 'loading', summary })
    try {
      const { version } = await api.getVersion(docId, summary.id)
      setPreview({ status: 'ready', summary, version })
    } catch {
      setPreview({ status: 'error', summary })
    }
  }

  async function doRestore() {
    if (preview?.status !== 'ready' || !editorApi) throw new Error(t('hist.editorNotReady'))
    setRestoring(true)
    try {
      await editorApi.setContentFromVersion(preview.version.content)
    } catch (e) {
      throw new Error(e instanceof Error && e.message ? e.message : t('hist.restoreFailed'))
    } finally {
      setRestoring(false)
    }
    setNotice(t('hist.restored'))
    setPreview(null)
    await reload()
  }

  if (load.status === 'loading') {
    return (
      <div aria-busy="true">
        <p className="sr-only" role="status">{t('common.loading')}</p>
        <div className="skeleton mb-3 h-14" aria-hidden />
        <div className="skeleton mb-3 h-14" aria-hidden />
        <div className="skeleton h-14" aria-hidden />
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

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p role="status" aria-live="polite" className="sr-only">{notice}</p>
      {error && <p role="alert" className="rounded-xl border border-line bg-surface2 px-3 py-2 text-sm text-danger">{error}</p>}

      {canWrite && (
        <form className="flex flex-col gap-2" onSubmit={(e) => void onSaveNow(e)}>
          <label htmlFor="hist-label" className="text-sm font-semibold">{t('hist.labelField')}</label>
          <input id="hist-label" className="input" value={label} maxLength={80} placeholder={t('hist.labelPlaceholder')} onChange={(e) => setLabel(e.target.value)} />
          <button type="submit" className="btn-primary self-start" disabled={saving}>
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {saving ? t('hist.saving') : t('hist.saveNow')}
          </button>
        </form>
      )}

      {load.versions.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-6 text-center">
          <History size={28} className="text-muted" aria-hidden />
          <p className="text-sm font-medium">{t('hist.empty')}</p>
          <p className="text-xs text-muted">{t('hist.emptyHint')}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {load.versions.map((v) => (
            <li key={v.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {t('hist.versionN', { n: v.version })}
                  {v.label ? <span className="break-words font-normal text-muted"> · {v.label}</span> : null}
                </p>
                <p className="break-words text-xs text-muted">
                  {formatDate(v.created_at, lang)} · {t('hist.by', { name: v.created_by_name })}
                </p>
              </div>
              <button
                type="button"
                className="btn-icon"
                aria-label={t('hist.previewOf', { n: v.version })}
                aria-pressed={preview?.summary.id === v.id}
                onClick={() => void openPreview(v)}
              >
                <Eye size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {preview && (
        <section aria-labelledby="hist-preview" className="rounded-xl border border-line p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 id="hist-preview" className="text-sm font-semibold">{t('hist.previewTitle', { n: preview.summary.version })}</h3>
            <button type="button" className="btn-icon -mr-2" aria-label={t('hist.closePreview')} onClick={() => setPreview(null)}>
              <X size={18} aria-hidden />
            </button>
          </div>
          {preview.status === 'loading' && (
            <div aria-busy="true">
              <p className="sr-only" role="status">{t('hist.previewLoading')}</p>
              <div className="skeleton h-40" aria-hidden />
            </div>
          )}
          {preview.status === 'error' && (
            <div role="alert" className="flex flex-col items-start gap-2">
              <p className="text-sm text-danger">{t('hist.previewError')}</p>
              <button type="button" className="btn-secondary" onClick={() => void openPreview(preview.summary)}>{t('common.retry')}</button>
            </div>
          )}
          {preview.status === 'ready' && (
            <>
              {/* sandbox sem allow-scripts + CSP no srcDoc: nada executa, mesmo com HTML malicioso */}
              <iframe
                title={t('hist.previewTitle', { n: preview.summary.version })}
                sandbox=""
                referrerPolicy="no-referrer"
                srcDoc={buildPreviewDoc(preview.version.content)}
                className="h-56 w-full rounded-lg border border-line bg-white"
              />
              {canWrite && (
                <div className="mt-3">
                  <RestoreButton
                    version={preview.summary.version}
                    disabled={!editorApi || restoring}
                    notReady={!editorApi}
                    onConfirm={doRestore}
                  />
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  )
}

function RestoreButton({ version, disabled, notReady, onConfirm }: { version: number; disabled: boolean; notReady: boolean; onConfirm: () => Promise<void> }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn-primary" disabled={disabled} onClick={() => setOpen(true)} aria-describedby={notReady ? 'hist-not-ready' : undefined}>
        <RotateCcw size={16} aria-hidden /> {t('hist.restore')}
      </button>
      {notReady && <p id="hist-not-ready" className="mt-1 text-xs text-muted">{t('hist.editorNotReady')}</p>}
      <ConfirmDialog
        open={open}
        title={t('hist.restoreTitle')}
        body={t('hist.restoreBody', { n: version })}
        confirmLabel={t('hist.restoreConfirm')}
        onClose={() => setOpen(false)}
        onConfirm={onConfirm}
      />
    </>
  )
}
