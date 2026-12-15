'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import Dialog from '@/components/Dialog'
import { useT } from '@/i18n/provider'

interface Props {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  onClose: () => void
  /** Deve lançar em caso de falha; a mensagem do erro aparece no diálogo. */
  onConfirm: () => Promise<void>
}

/** Confirmação genérica (o ConfirmDeleteDialog existente é específico de exclusão de documento). */
export default function ConfirmDialog({ open, title, body, confirmLabel, danger, onClose, onConfirm }: Props) {
  const { t } = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('share.actionError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={() => { setError(null); onClose() }} title={title}>
      <p className="text-sm leading-relaxed text-muted">{body}</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={busy} autoFocus>{t('common.cancel')}</button>
        <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={() => void confirm()} disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
