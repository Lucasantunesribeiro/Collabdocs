'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import Dialog from '@/components/Dialog'
import { useT } from '@/i18n/provider'

interface Props {
  title: string | null // null = fechado
  onClose: () => void
  onConfirm: () => Promise<void>
}

export default function ConfirmDeleteDialog({ title, onClose, onConfirm }: Props) {
  const { t } = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('delete.failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={title !== null} onClose={() => { setError(null); onClose() }} title={t('delete.title')}>
      <p className="text-sm leading-relaxed text-muted">{t('delete.body', { title: title ?? '' })}</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={busy} autoFocus>{t('common.cancel')}</button>
        <button type="button" className="btn-danger" onClick={confirm} disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
          {t('delete.confirm')}
        </button>
      </div>
    </Dialog>
  )
}
