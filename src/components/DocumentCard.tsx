'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { Check, Loader2, Pencil, Trash2, Users, X } from 'lucide-react'
import RoleBadge from '@/components/RoleBadge'
import { useT } from '@/i18n/provider'
import { formatRelative } from '@/lib/format'
import type { DocumentSummary } from '@/types/api'

interface Props {
  doc: DocumentSummary
  onRename: (id: string, title: string) => Promise<void>
  onDelete: (doc: DocumentSummary) => void
}

export default function DocumentCard({ doc, onRename, onDelete }: Props) {
  const { t, lang } = useT()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(doc.title)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const renameBtn = useRef<HTMLButtonElement>(null)

  const canRename = doc.role !== 'viewer'
  const canDelete = doc.role === 'owner'

  async function commit() {
    const title = value.trim()
    if (!title || title === doc.title) {
      setEditing(false)
      setValue(doc.title)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onRename(doc.id, title)
      setEditing(false)
      requestAnimationFrame(() => renameBtn.current?.focus())
    } catch (e) {
      setError(e instanceof Error ? e.message : t('rename.failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="card group relative flex min-h-[11rem] animate-rise flex-col gap-3 p-5 transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_18px_40px_-24px_rgb(var(--shadow)/0.45)] motion-reduce:hover:translate-y-0">
      <div className="flex items-start justify-between gap-2">
        {editing ? (
          <form className="flex min-w-0 flex-1 items-center gap-1" onSubmit={(e) => { e.preventDefault(); void commit() }}>
            <input
              autoFocus
              className="input !min-h-[44px]"
              aria-label={t('rename.label', { title: doc.title })}
              value={value}
              maxLength={200}
              disabled={saving}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') { setEditing(false); setValue(doc.title) } }}
            />
            <button type="submit" className="btn-icon" disabled={saving} aria-label={t('common.save')}>
              {saving ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Check size={18} aria-hidden />}
            </button>
            <button type="button" className="btn-icon" disabled={saving} aria-label={t('common.cancel')} onClick={() => { setEditing(false); setValue(doc.title); setError(null) }}>
              <X size={18} aria-hidden />
            </button>
          </form>
        ) : (
          <h3 className="min-w-0 flex-1 font-display text-lg font-semibold leading-snug">
            <Link href={`/document/${doc.id}`} className="block min-h-[44px] break-words py-2 transition-colors hover:text-accent" aria-label={t('dash.open', { title: doc.title })}>
              {doc.title}
            </Link>
          </h3>
        )}
        {!editing && (
          <div className="-mr-2 -mt-1 flex shrink-0 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
            {canRename && (
              <button ref={renameBtn} type="button" className="btn-icon" aria-label={`${t('common.rename')}: ${doc.title}`} onClick={() => { setValue(doc.title); setEditing(true) }}>
                <Pencil size={18} aria-hidden />
              </button>
            )}
            {canDelete && (
              <button type="button" className="btn-icon hover:!text-danger" aria-label={`${t('common.delete')}: ${doc.title}`} onClick={() => onDelete(doc)}>
                <Trash2 size={18} aria-hidden />
              </button>
            )}
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {doc.excerpt && <p className="line-clamp-3 break-words text-sm leading-relaxed text-muted">{doc.excerpt}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3 text-xs text-muted">
        <RoleBadge role={doc.role} />
        <span>{t('dash.updated', { when: formatRelative(doc.updated_at, lang) })}</span>
        {doc.role !== 'owner' && doc.owner_name && <span>{t('dash.by', { name: doc.owner_name })}</span>}
        {doc.collaborator_count > 0 && (
          <span className="inline-flex items-center gap-1">
            <Users size={13} aria-hidden />
            {doc.collaborator_count === 1 ? t('dash.collabs1') : t('dash.collabs', { n: doc.collaborator_count })}
          </span>
        )}
      </div>
    </li>
  )
}
