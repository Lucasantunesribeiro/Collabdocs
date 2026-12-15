'use client'

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { EditorLabels } from './labels'
import { validateImage, validateLinkUrl } from './utils'

/**
 * Modal acessível sobre <dialog>: o navegador cuida do focus trap, do Esc e de devolver
 * o foco a quem abriu. O conteúdo só é montado enquanto aberto (estado limpo a cada uso).
 */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose() // clique no fundo
      }}
      className="cd-dialog m-auto w-[min(92vw,28rem)] rounded-xl border border-slate-300 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="p-5">
        <h2 id={titleId} className="mb-4 text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}

const inputClass =
  'mt-1 block min-h-[44px] w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-base text-slate-900 ' +
  'focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700 aria-[invalid=true]:border-red-700 ' +
  'dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-blue-400'
const primaryBtn =
  'min-h-[44px] rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const secondaryBtn =
  'min-h-[44px] rounded-md border border-slate-400 px-4 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-slate-500 dark:hover:bg-slate-800'

function FieldError({ id, message }: { id: string; message: string | null }) {
  return (
    <p id={id} role="alert" className="mt-1 min-h-[1.25rem] text-sm text-red-700 dark:text-red-400">
      {message}
    </p>
  )
}

// ------------------------------------------------------------------ link

export interface LinkDialogProps {
  labels: EditorLabels
  initialHref: string
  /** true quando não há texto selecionado nem link sob o cursor: pedimos o texto do link. */
  needsText: boolean
  onApply: (href: string, text?: string) => void
  onRemove: () => void
  onClose: () => void
}

export function LinkDialog({ labels, initialHref, needsText, onApply, onRemove, onClose }: LinkDialogProps) {
  const [href, setHref] = useState(initialHref)
  const [text, setText] = useState('')
  const [error, setError] = useState<{ field: 'href' | 'text'; message: string } | null>(null)
  const urlId = useId()
  const textId = useId()
  const errId = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (needsText && !text.trim()) return setError({ field: 'text', message: labels.linkErrText })
    const result = validateLinkUrl(href)
    if (!result.ok) {
      const map = {
        empty: labels.linkErrEmpty,
        invalid: labels.linkErrInvalid,
        protocol: labels.linkErrProtocol,
        too_long: labels.linkErrTooLong,
      } as const
      return setError({ field: 'href', message: map[result.reason] })
    }
    onApply(result.url, needsText ? text.trim() : undefined)
  }

  return (
    <Modal title={labels.linkTitle} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {needsText && (
          <div className="mb-2">
            <label htmlFor={textId} className="block text-sm font-medium">
              {labels.linkText}
            </label>
            <input
              id={textId}
              className={inputClass}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={error?.field === 'text'}
              aria-describedby={error?.field === 'text' ? errId : undefined}
              autoComplete="off"
            />
            {error?.field === 'text' && <FieldError id={errId} message={error.message} />}
          </div>
        )}
        <label htmlFor={urlId} className="block text-sm font-medium">
          {labels.linkUrl}
        </label>
        <input
          id={urlId}
          className={inputClass}
          value={href}
          onChange={(e) => setHref(e.target.value)}
          inputMode="url"
          autoComplete="off"
          autoFocus
          aria-invalid={error?.field === 'href'}
          aria-describedby={error?.field === 'href' ? errId : undefined}
        />
        {error?.field === 'href' ? <FieldError id={errId} message={error.message} /> : <p className="min-h-[1.25rem]" />}
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {initialHref && (
            <button type="button" className={`${secondaryBtn} mr-auto`} onClick={onRemove}>
              {labels.linkRemove}
            </button>
          )}
          <button type="button" className={secondaryBtn} onClick={onClose}>
            {labels.cancel}
          </button>
          <button type="submit" className={primaryBtn}>
            {labels.linkApply}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ------------------------------------------------------------------ imagem

export interface ImageDialogProps {
  labels: EditorLabels
  onInsert: (src: string, alt: string) => void
  onClose: () => void
}

export function ImageDialog({ labels, onInsert, onClose }: ImageDialogProps) {
  const [src, setSrc] = useState('')
  const [alt, setAlt] = useState('')
  const [error, setError] = useState<{ field: 'src' | 'alt'; message: string } | null>(null)
  const srcId = useId()
  const altId = useId()
  const altHintId = useId()
  const errId = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = validateImage(src, alt)
    if (!result.ok) {
      if (result.reason === 'alt_required') return setError({ field: 'alt', message: labels.imageErrAlt })
      const map = {
        empty: labels.imageErrEmpty,
        invalid: labels.imageErrInvalid,
        protocol: labels.imageErrProtocol,
        too_long: labels.imageErrInvalid,
      } as const
      return setError({ field: 'src', message: map[result.reason] })
    }
    onInsert(result.src, result.alt)
  }

  return (
    <Modal title={labels.imageTitle} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label htmlFor={srcId} className="block text-sm font-medium">
          {labels.imageUrl}
        </label>
        <input
          id={srcId}
          className={inputClass}
          value={src}
          onChange={(e) => setSrc(e.target.value)}
          inputMode="url"
          autoComplete="off"
          autoFocus
          aria-invalid={error?.field === 'src'}
          aria-describedby={error?.field === 'src' ? errId : undefined}
        />
        {error?.field === 'src' ? <FieldError id={errId} message={error.message} /> : <p className="min-h-[1.25rem]" />}
        <label htmlFor={altId} className="mt-1 block text-sm font-medium">
          {labels.imageAlt}
        </label>
        <input
          id={altId}
          className={inputClass}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          autoComplete="off"
          aria-invalid={error?.field === 'alt'}
          aria-describedby={error?.field === 'alt' ? `${altHintId} ${errId}` : altHintId}
        />
        <p id={altHintId} className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          {labels.imageAltHint}
        </p>
        {error?.field === 'alt' && <FieldError id={errId} message={error.message} />}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className={secondaryBtn} onClick={onClose}>
            {labels.cancel}
          </button>
          <button type="submit" className={primaryBtn}>
            {labels.imageInsert}
          </button>
        </div>
      </form>
    </Modal>
  )
}
