'use client'

import { useId, useState } from 'react'
import { Loader2 } from 'lucide-react'
import Dialog from '@/components/Dialog'
import { useT } from '@/i18n/provider'

interface Props {
  open: boolean
  onClose: () => void
  onCreate: (title: string) => Promise<void>
}

export default function CreateDocumentDialog({ open, onClose, onCreate }: Props) {
  const { t } = useT()
  const inputId = useId()
  const errId = useId()
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = title.trim()
    if (!value) return setError(t('create.required'))
    if (value.length > 200) return setError(t('create.tooLong'))
    setBusy(true)
    setError(null)
    try {
      await onCreate(value)
      setTitle('')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('dash.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={() => { setError(null); onClose() }} title={t('create.title')}>
      <form onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium">{t('create.label')}</label>
        <input
          id={inputId}
          className="input"
          autoFocus
          value={title}
          maxLength={200}
          placeholder={t('create.placeholder')}
          aria-invalid={!!error}
          aria-describedby={error ? errId : undefined}
          onChange={(e) => setTitle(e.target.value)}
          disabled={busy}
        />
        {error && <p id={errId} role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {t('create.submit')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
