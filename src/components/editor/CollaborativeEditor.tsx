'use client'

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import type * as Y from 'yjs'
import './editor.css'
import { LinkDialog, ImageDialog } from './Dialogs'
import { EditorSkeleton } from './EditorSkeleton'
import { Toolbar } from './Toolbar'
import { buildExtensions } from './extensions'
import { DEFAULT_LABELS, type EditorLabels } from './labels'
import { htmlToMarkdown } from './markdown'
import { SaveScheduler, type SchedulerState } from './saveScheduler'
import { useCollabSession, type CollabSession } from './useCollabSession'
import { claimSeed, colorForUser, encodeYjsState } from './utils'
import type {
  CollaborativeEditorProps,
  ConnectionState,
  EditorApi,
  EditorStatus,
  Peer,
  SavingState,
} from './types'

export type { CollaborativeEditorProps, EditorApi, EditorStatus, EditorRole } from './types'
export type { EditorLabels } from './labels'

function useLatest<T>(value: T) {
  const ref = useRef(value)
  ref.current = value
  return ref
}

// ------------------------------------------------------------------ componente público

/**
 * Editor colaborativo (Tiptap 3 + Yjs + y-partyserver).
 * Use com `key={docId}` e carregue via `EditorLoader` (next/dynamic, ssr:false).
 */
export const CollaborativeEditor = forwardRef<EditorApi, CollaborativeEditorProps>(function CollaborativeEditor(props, ref) {
  const { docId, role, user, initialHtml, initialYjsState, fetchCollabToken, onSave, onStatusChange, onReady, hideStatusBar, className } = props
  const labels = useMemo<EditorLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels }), [props.labels])

  const { session, connection, synced, peers } = useCollabSession({ docId, initialYjsState, fetchCollabToken })

  const [saving, setSaving] = useState<SavingState>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<Date | undefined>()
  const onSaveState = useCallback((state: SchedulerState) => {
    setSaving(state)
    if (state === 'saved') setLastSavedAt(new Date())
  }, [])

  // Notifica a página só quando algo muda de fato.
  const onStatusRef = useLatest(onStatusChange)
  const status = useMemo<EditorStatus>(() => ({ connection, saving, lastSavedAt, peers }), [connection, saving, lastSavedAt, peers])
  useEffect(() => {
    onStatusRef.current?.(status)
  }, [status, onStatusRef])

  const apiRef = useRef<EditorApi | null>(null)
  const onReadyRef = useLatest(onReady)
  const htmlFallback = useLatest(initialHtml)
  const registerApi = useCallback(
    (api: EditorApi | null) => {
      apiRef.current = api
      if (api) onReadyRef.current?.(api)
    },
    [onReadyRef],
  )
  useImperativeHandle(
    ref,
    () => ({
      getHTML: () => apiRef.current?.getHTML() ?? htmlFallback.current,
      getMarkdown: () => apiRef.current?.getMarkdown() ?? htmlToMarkdown(htmlFallback.current),
      setContentFromVersion: (html) =>
        apiRef.current ? apiRef.current.setContentFromVersion(html) : Promise.reject(new Error('Editor ainda não está pronto.')),
      focus: () => apiRef.current?.focus(),
    }),
    [htmlFallback],
  )

  if (!session) return <EditorSkeleton label={labels.loading} />

  return (
    <EditorView
      // Recria o editor quando o provider passa de ausente (offline) para presente; o Y.Doc é o mesmo.
      key={session.provider ? 'online' : 'local'}
      session={session}
      role={role}
      user={user}
      labels={labels}
      initialHtml={initialHtml}
      synced={synced}
      connection={connection}
      saving={saving}
      lastSavedAt={lastSavedAt}
      peers={peers}
      onSave={onSave}
      onSaveState={onSaveState}
      registerApi={registerApi}
      hideStatusBar={hideStatusBar}
      className={className}
    />
  )
})

// ------------------------------------------------------------------ visão do editor

interface ViewProps {
  session: CollabSession
  role: CollaborativeEditorProps['role']
  user: CollaborativeEditorProps['user']
  labels: EditorLabels
  initialHtml: string
  synced: boolean
  connection: ConnectionState
  saving: SavingState
  lastSavedAt?: Date
  peers: Peer[]
  onSave: CollaborativeEditorProps['onSave']
  onSaveState: (s: SchedulerState) => void
  registerApi: (api: EditorApi | null) => void
  hideStatusBar?: boolean
  className?: string
}

function EditorView(p: ViewProps) {
  const { session, role, user, labels, synced, connection } = p
  const { ydoc, provider } = session
  const denied = connection === 'denied'
  const canEdit = (role === 'owner' || role === 'editor') && !denied
  const canEditRef = useLatest(canEdit)

  const extensions = useMemo(
    () =>
      buildExtensions({
        ydoc,
        provider,
        user: { name: user.name, color: colorForUser(user.id) },
        placeholder: labels.placeholder,
      }),
    [ydoc, provider, user.name, user.id, labels.placeholder],
  )

  const editor = useEditor(
    {
      extensions,
      editable: canEdit,
      immediatelyRender: false,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: 'cd-content',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': labels.editorAriaLabel,
          spellcheck: 'true',
        },
      },
    },
    [extensions],
  )

  useEffect(() => {
    editor?.setEditable(canEdit)
  }, [editor, canEdit])

  // ---- salvamento
  const onSaveRef = useLatest(p.onSave)
  const onSaveStateRef = useLatest(p.onSaveState)
  const snapshotRef = useRef(false)
  const schedulerRef = useRef<SaveScheduler | null>(null)

  useEffect(() => {
    if (!editor || role === 'viewer') return
    const scheduler = new SaveScheduler({
      onState: (s) => onSaveStateRef.current(s),
      save: async () => {
        const snapshot = snapshotRef.current
        snapshotRef.current = false
        try {
          await onSaveRef.current({
            html: editor.getHTML(),
            yjsState: encodeYjsState(ydoc),
            ...(snapshot ? { snapshot: true } : {}),
          })
        } catch (error) {
          if (snapshot) snapshotRef.current = true
          console.error('[editor] falha ao salvar documento', error)
          throw error
        }
      },
    })
    schedulerRef.current = scheduler

    // Só mudanças LOCAIS contam: updates vindos do provider (WebSocket/BroadcastChannel) têm origin === provider
    // e o estado inicial é aplicado com origin 'initial'. Quem fez a edição é quem salva.
    const onUpdate = (_update: Uint8Array, origin: unknown) => {
      if (origin === provider || origin === 'initial') return
      if (!canEditRef.current) return
      scheduler.markDirty()
    }
    ydoc.on('update', onUpdate)

    const flush = () => {
      if (canEditRef.current && scheduler.isDirty) void scheduler.flush()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)

    return () => {
      ydoc.off('update', onUpdate)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      flush() // melhor esforço ao desmontar (o save lê editor/ydoc de forma síncrona)
      scheduler.dispose()
      schedulerRef.current = null
    }
  }, [editor, ydoc, provider, role, onSaveRef, onSaveStateRef, canEditRef])

  // ---- semeadura de documento antigo (só depois do primeiro sync)
  const seededRef = useRef(false)
  useEffect(() => {
    if (!editor || !synced || !canEdit || seededRef.current || !p.initialHtml.trim()) return
    seededRef.current = true
    // Jitter: dois editores abrindo juntos não decidem no mesmo instante. A marca `seeded` é
    // gravada na mesma transação da checagem e propaga pelo Yjs antes do conteúdo.
    const timer = setTimeout(() => {
      if (editor.isDestroyed) return
      if (!claimSeed(ydoc, p.initialHtml, canEditRef.current)) return
      try {
        editor.commands.setContent(p.initialHtml)
      } catch (error) {
        console.error('[editor] falha ao semear conteúdo antigo', error)
        ydoc.getMap('meta').delete('seeded')
      }
    }, 150 + Math.random() * 350)
    return () => clearTimeout(timer)
  }, [editor, synced, canEdit, ydoc, p.initialHtml, canEditRef])

  // ---- API imperativa
  const { registerApi } = p
  useEffect(() => {
    if (!editor) return
    const api: EditorApi = {
      getHTML: () => editor.getHTML(),
      getMarkdown: () => htmlToMarkdown(editor.getHTML()),
      focus: () => {
        editor.commands.focus()
      },
      setContentFromVersion: async (html) => {
        const scheduler = schedulerRef.current
        if (!canEditRef.current || !scheduler) throw new Error('Sem permissão para restaurar versões.')
        snapshotRef.current = true
        editor.commands.setContent(html) // passa pelo plugin Yjs: propaga a todos como edição normal
        scheduler.markDirty()
        const ok = await scheduler.flush(true)
        if (!ok) throw new Error('Não foi possível salvar a versão restaurada.')
      },
    }
    registerApi(api)
    return () => registerApi(null)
  }, [editor, registerApi, canEditRef])

  // ---- diálogos
  const [dialog, setDialog] = useState<null | { type: 'link'; href: string; needsText: boolean } | { type: 'image' }>(null)
  const openLink = () => {
    if (!editor) return
    setDialog({
      type: 'link',
      href: (editor.getAttributes('link').href as string | undefined) ?? '',
      needsText: editor.state.selection.empty && !editor.isActive('link'),
    })
  }
  const closeDialog = () => {
    setDialog(null)
    editor?.commands.focus()
  }

  // Ctrl/Cmd+clique (ou clique, no modo leitura) abre o link em outra aba.
  const onContentClick = (e: MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[href]') as HTMLAnchorElement | null
    if (!anchor) return
    if (e.metaKey || e.ctrlKey || !canEdit) {
      e.preventDefault()
      window.open(anchor.href, '_blank', 'noopener,noreferrer')
    }
  }

  const words = useEditorState({
    editor,
    selector: ({ editor: e }) => (e?.storage.characterCount?.words() as number | undefined) ?? 0,
  })

  if (!editor) return <EditorSkeleton label={labels.loading} />

  return (
    <div
      className={`cd-editor relative flex flex-col overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700 ${p.className ?? ''}`}
    >
      {denied && (
        <div role="alert" className="border-b border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          {labels.denied}
        </div>
      )}
      {canEdit ? (
        <div className="sticky top-0 z-10">
          <Toolbar editor={editor} labels={labels} onLink={openLink} onImage={() => setDialog({ type: 'image' })} />
        </div>
      ) : (
        !denied && (
          <div className="border-b border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {labels.readOnly}
          </div>
        )
      )}

      {/* o clique é só delegação para abrir links; a edição acontece dentro do EditorContent */}
      <div onClick={onContentClick} className="flex-1">
        <EditorContent editor={editor} />
      </div>

      {!p.hideStatusBar && (
        <StatusBar
          labels={labels}
          connection={connection}
          saving={p.saving}
          lastSavedAt={p.lastSavedAt}
          peers={p.peers}
          words={words ?? 0}
          showSave={role !== 'viewer'}
        />
      )}

      {dialog?.type === 'link' && (
        <LinkDialog
          labels={labels}
          initialHref={dialog.href}
          needsText={dialog.needsText}
          onClose={closeDialog}
          onRemove={() => {
            editor.chain().focus().extendMarkRange('link').unsetLink().run()
            setDialog(null)
          }}
          onApply={(href, text) => {
            if (text) {
              editor
                .chain()
                .focus()
                .insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
                .run()
            } else {
              editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
            }
            setDialog(null)
          }}
        />
      )}
      {dialog?.type === 'image' && (
        <ImageDialog
          labels={labels}
          onClose={closeDialog}
          onInsert={(src, alt) => {
            editor.chain().focus().setImage({ src, alt }).run()
            setDialog(null)
          }}
        />
      )}
    </div>
  )
}

// ------------------------------------------------------------------ barra de status

function StatusBar({
  labels,
  connection,
  saving,
  lastSavedAt,
  peers,
  words,
  showSave,
}: {
  labels: EditorLabels
  connection: ConnectionState
  saving: SavingState
  lastSavedAt?: Date
  peers: Peer[]
  words: number
  showSave: boolean
}) {
  const connText: Record<ConnectionState, string> = {
    connecting: labels.connecting,
    connected: labels.connected,
    reconnecting: labels.reconnecting,
    offline: labels.offline,
    denied: labels.denied,
  }
  const dot: Record<ConnectionState, string> = {
    connecting: 'bg-amber-500',
    connected: 'bg-green-600',
    reconnecting: 'bg-amber-500',
    offline: 'bg-slate-500',
    denied: 'bg-red-600',
  }
  const time = lastSavedAt?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) ?? ''
  const saveText: Record<SavingState, string> = {
    idle: labels.saveIdle,
    pending: labels.savePending,
    saving: labels.saving,
    saved: labels.saved(time),
    error: labels.saveError,
  }

  return (
    <div className="cd-statusbar flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${dot[connection]}`} />
        {connText[connection]}
      </span>
      {/* região viva: leitores de tela anunciam salvamento/erro/offline sem roubar o foco */}
      <span role="status" aria-live="polite" className={saving === 'error' ? 'font-medium text-red-700 dark:text-red-400' : ''}>
        {showSave ? saveText[saving] : ''}
        {connection === 'offline' ? ` ${labels.offlineHint}` : ''}
      </span>
      <span className="ml-auto inline-flex items-center gap-3">
        {peers.length > 0 && (
          <span className="inline-flex items-center gap-1" role="list" aria-label={labels.peersLabel(peers.length)}>
            {peers.slice(0, 6).map((peer) => (
              <span
                key={`${peer.name}|${peer.color}`}
                role="listitem"
                title={peer.name}
                aria-label={peer.name}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: peer.color }}
              >
                {peer.name.trim().charAt(0).toUpperCase()}
              </span>
            ))}
            {peers.length > 6 && <span className="text-xs">+{peers.length - 6}</span>}
          </span>
        )}
        <span>{labels.words(words)}</span>
      </span>
    </div>
  )
}

export default CollaborativeEditor
