'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import {
  Bold, Code, FileCode, Heading1, Heading2, Heading3, Image as ImageIcon, Italic, Link2,
  List, ListChecks, ListOrdered, Minus, Pilcrow, Quote, Redo2, Strikethrough, Table2, Underline, Undo2,
} from 'lucide-react'
import type { EditorLabels } from './labels'

interface ToolbarProps {
  editor: Editor
  labels: EditorLabels
  onLink: () => void
  onImage: () => void
}

interface BtnProps {
  label: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
  children: ReactNode
  /** botão com texto visível (ferramentas de tabela) */
  text?: boolean
}

function Btn({ label, onClick, active, disabled, children, text }: BtnProps) {
  return (
    <button
      type="button"
      data-tb=""
      tabIndex={-1}
      title={label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      // mousedown não rouba o foco/seleção do editor
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={
        'inline-flex h-10 shrink-0 items-center justify-center rounded-md text-slate-800 ' +
        'hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-700 ' +
        'disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-blue-100 aria-pressed:text-blue-900 ' +
        'dark:text-slate-100 dark:hover:bg-slate-700 dark:aria-pressed:bg-blue-900 dark:aria-pressed:text-blue-100 ' +
        (text ? 'gap-1 px-3 text-sm whitespace-nowrap' : 'w-10')
      }
    >
      {children}
    </button>
  )
}

function Sep() {
  return <span role="separator" aria-orientation="vertical" className="mx-1 h-6 w-px shrink-0 bg-slate-300 dark:bg-slate-600" />
}

const ICON = { size: 18, 'aria-hidden': true, strokeWidth: 2 } as const

export function Toolbar({ editor, labels, onLink, onImage }: ToolbarProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const [focusIdx, setFocusIdx] = useState(0)

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      p: e.isActive('paragraph'),
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      codeBlock: e.isActive('codeBlock'),
      quote: e.isActive('blockquote'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      link: e.isActive('link'),
      inTable: e.isActive('table'),
    }),
  })

  const chain = () => editor.chain().focus()

  // Navegação por setas (roving tabindex): só um botão fica na ordem de Tab.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(barRef.current?.querySelectorAll<HTMLButtonElement>('button[data-tb]:not(:disabled)') ?? [])
    if (!buttons.length) return
    const current = buttons.findIndex((b) => b === document.activeElement)
    let next = -1
    if (e.key === 'ArrowRight') next = (current + 1) % buttons.length
    else if (e.key === 'ArrowLeft') next = (current - 1 + buttons.length) % buttons.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = buttons.length - 1
    if (next < 0) return
    e.preventDefault()
    buttons[next].focus()
  }

  const onFocus = () => {
    const all = Array.from(barRef.current?.querySelectorAll<HTMLButtonElement>('button[data-tb]') ?? [])
    const idx = all.findIndex((b) => b === document.activeElement)
    if (idx >= 0 && idx !== focusIdx) setFocusIdx(idx)
  }

  // Aplica tabIndex=0 só ao botão "atual" (os demais ficam -1).
  const refCallback = (node: HTMLDivElement | null) => {
    barRef.current = node
    if (!node) return
    const all = Array.from(node.querySelectorAll<HTMLButtonElement>('button[data-tb]'))
    const safe = Math.min(focusIdx, all.length - 1)
    all.forEach((b, i) => {
      b.tabIndex = i === safe && !b.disabled ? 0 : -1
    })
    if (all[safe]?.disabled) all.find((b) => !b.disabled)?.setAttribute('tabindex', '0')
  }

  return (
    <div
      ref={refCallback}
      role="toolbar"
      aria-label={labels.toolbar}
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      className="cd-toolbar flex items-center gap-0.5 overflow-x-auto border-b border-slate-300 bg-slate-50 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
    >
      <Btn label={labels.undo} onClick={() => chain().undo().run()} disabled={!s.canUndo}><Undo2 {...ICON} /></Btn>
      <Btn label={labels.redo} onClick={() => chain().redo().run()} disabled={!s.canRedo}><Redo2 {...ICON} /></Btn>
      <Sep />
      <Btn label={labels.paragraph} active={s.p} onClick={() => chain().setParagraph().run()}><Pilcrow {...ICON} /></Btn>
      <Btn label={labels.heading1} active={s.h1} onClick={() => chain().toggleHeading({ level: 1 }).run()}><Heading1 {...ICON} /></Btn>
      <Btn label={labels.heading2} active={s.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}><Heading2 {...ICON} /></Btn>
      <Btn label={labels.heading3} active={s.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}><Heading3 {...ICON} /></Btn>
      <Sep />
      <Btn label={labels.bold} active={s.bold} onClick={() => chain().toggleBold().run()}><Bold {...ICON} /></Btn>
      <Btn label={labels.italic} active={s.italic} onClick={() => chain().toggleItalic().run()}><Italic {...ICON} /></Btn>
      <Btn label={labels.underline} active={s.underline} onClick={() => chain().toggleUnderline().run()}><Underline {...ICON} /></Btn>
      <Btn label={labels.strike} active={s.strike} onClick={() => chain().toggleStrike().run()}><Strikethrough {...ICON} /></Btn>
      <Btn label={labels.code} active={s.code} onClick={() => chain().toggleCode().run()}><Code {...ICON} /></Btn>
      <Sep />
      <Btn label={labels.bulletList} active={s.bullet} onClick={() => chain().toggleBulletList().run()}><List {...ICON} /></Btn>
      <Btn label={labels.orderedList} active={s.ordered} onClick={() => chain().toggleOrderedList().run()}><ListOrdered {...ICON} /></Btn>
      <Btn label={labels.taskList} active={s.task} onClick={() => chain().toggleTaskList().run()}><ListChecks {...ICON} /></Btn>
      <Sep />
      <Btn label={labels.blockquote} active={s.quote} onClick={() => chain().toggleBlockquote().run()}><Quote {...ICON} /></Btn>
      <Btn label={labels.codeBlock} active={s.codeBlock} onClick={() => chain().toggleCodeBlock().run()}><FileCode {...ICON} /></Btn>
      <Btn label={labels.horizontalRule} onClick={() => chain().setHorizontalRule().run()}><Minus {...ICON} /></Btn>
      <Sep />
      <Btn label={labels.link} active={s.link} onClick={onLink}><Link2 {...ICON} /></Btn>
      <Btn label={labels.image} onClick={onImage}><ImageIcon {...ICON} /></Btn>
      <Btn label={labels.table} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 {...ICON} /></Btn>
      {s.inTable && (
        <>
          <Sep />
          <span role="group" aria-label={labels.tableTools} className="flex items-center gap-0.5">
            <Btn text label={labels.addRow} onClick={() => chain().addRowAfter().run()}>+ {labels.addRow}</Btn>
            <Btn text label={labels.deleteRow} onClick={() => chain().deleteRow().run()}>− {labels.deleteRow}</Btn>
            <Btn text label={labels.addColumn} onClick={() => chain().addColumnAfter().run()}>+ {labels.addColumn}</Btn>
            <Btn text label={labels.deleteColumn} onClick={() => chain().deleteColumn().run()}>− {labels.deleteColumn}</Btn>
            <Btn text label={labels.deleteTable} onClick={() => chain().deleteTable().run()}>{labels.deleteTable}</Btn>
          </span>
        </>
      )}
    </div>
  )
}
