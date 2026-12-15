'use client'

import { useState } from 'react'
import { FileDown, FileText } from 'lucide-react'
import type { EditorApi } from '@/components/editor/types'
import { exportMarkdown, exportPdf } from '@/components/editor/export'
import { useT } from '@/i18n/provider'

interface Props {
  title: string
  editorApi: EditorApi | null
}

export default function ExportPanel({ title, editorApi }: Props) {
  const { t } = useT()
  const [error, setError] = useState<string | null>(null)
  const ready = editorApi !== null

  function run(fn: (title: string, html: string) => void) {
    if (!editorApi) return
    setError(null)
    try {
      fn(title, editorApi.getHTML())
    } catch (e) {
      console.error('Falha ao exportar documento', e)
      setError(t('export.failed'))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{t('export.lead')}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" className="btn-secondary flex-1" disabled={!ready} onClick={() => run(exportMarkdown)}>
          <FileText size={16} aria-hidden /> {t('export.markdown')}
        </button>
        <button type="button" className="btn-secondary flex-1" disabled={!ready} onClick={() => run(exportPdf)}>
          <FileDown size={16} aria-hidden /> {t('export.pdf')}
        </button>
      </div>
      <p className="text-xs text-muted">{ready ? t('export.pdfHint') : t('export.notReady')}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  )
}
