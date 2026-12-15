'use client'

import dynamic from 'next/dynamic'
import { EditorSkeleton } from './EditorSkeleton'
import type { CollaborativeEditorProps } from './types'

/**
 * Carrega o editor só no navegador (Tiptap/Yjs não rodam no servidor) e fora do bundle inicial.
 * Fica num arquivo próprio de propósito: se morasse em CollaborativeEditor.tsx, importá-lo
 * traria o editor inteiro para o bundle da página e anularia o code splitting.
 * Com o loader, receba a API pela prop `onReady` (ref não atravessa next/dynamic).
 */
export const EditorLoader = dynamic<CollaborativeEditorProps>(
  () => import('./CollaborativeEditor').then((m) => m.CollaborativeEditor),
  { ssr: false, loading: () => <EditorSkeleton /> },
)
