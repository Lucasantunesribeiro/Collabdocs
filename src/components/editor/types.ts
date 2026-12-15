import type { EditorLabels } from './labels'

export type EditorRole = 'owner' | 'editor' | 'viewer'
export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'denied'
export type SavingState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
export interface Peer {
  name: string
  color: string
}

export interface EditorStatus {
  connection: ConnectionState
  saving: SavingState
  lastSavedAt?: Date
  peers: Peer[]
}

export interface EditorApi {
  getHTML(): string
  getMarkdown(): string
  /** Restauração: aplica pelo CRDT e dispara onSave com snapshot:true. Rejeita se o papel não edita ou se o salvamento falhar. */
  setContentFromVersion(html: string): Promise<void>
  focus(): void
}

export interface CollaborativeEditorProps {
  docId: string
  role: EditorRole
  user: { id: string; name: string }
  /** document.content */
  initialHtml: string
  /** document.yjs_state (base64) */
  initialYjsState: string | null
  /** Chama /api/collab-token. Em 401/403/404 lance um erro com `status`. */
  fetchCollabToken: () => Promise<{ token: string; url: string }>
  /** PUT na API. Deve lançar em caso de falha (o editor tenta de novo). */
  onSave: (p: { html: string; yjsState: string; snapshot?: boolean }) => Promise<void>
  onStatusChange?: (s: EditorStatus) => void
  /** Alternativa ao `ref` (necessária ao usar via next/dynamic / EditorLoader). */
  onReady?: (api: EditorApi) => void
  labels?: Partial<EditorLabels>
  /** Esconde a barra de status interna (palavras/conexão/salvo) se a página mostra a sua. */
  hideStatusBar?: boolean
  className?: string
}
