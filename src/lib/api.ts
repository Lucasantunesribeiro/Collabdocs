import { API_ERROR_MESSAGES, errorKindFromStatus, type ErrorKind } from '@/i18n/api-errors'
import { readLangFromDocument, type Lang } from '@/i18n/lang'
import { markSlowRequest, noteRetries, WAKING_THRESHOLD_MS } from '@/lib/server-status'
import type {
  Collaborator, CollabTokenResponse, CreatedInvite, CreateDocumentInput, Document, DocumentSummary,
  HealthStatus, InvitePreview, InviteRole, InviteSummary, UpdateDocumentInput, Version, VersionSummary,
} from '@/types/api'

/** Navegador sempre usa o proxy relativo; a URL do backend nunca sai do servidor. */
const BASE = '/api/dotnet'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly kind: ErrorKind
  constructor(status: number, code: string, message: string, kind: ErrorKind) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.kind = kind
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError

export function messageFor(kind: ErrorKind, lang: Lang = readLangFromDocument()): string {
  return API_ERROR_MESSAGES[lang][kind]
}

/** Cria o erro tipado. 400 mantém a mensagem específica do servidor (validação). */
export function toApiError(status: number, body: unknown, lang?: Lang): ApiError {
  const kind = errorKindFromStatus(status)
  const parsed = body && typeof body === 'object' ? (body as { error?: unknown; code?: unknown }) : {}
  const code = typeof parsed.code === 'string' ? parsed.code : kind.toUpperCase()
  const serverMessage = typeof parsed.error === 'string' ? parsed.error : ''
  const message = kind === 'badRequest' && serverMessage ? serverMessage : messageFor(kind, lang)
  return new ApiError(status, code, message, kind)
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const finishSlow: Array<() => void> = []
  const timer = setTimeout(() => finishSlow.push(markSlowRequest()), WAKING_THRESHOLD_MS)
  try {
    let res: Response
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
        cache: 'no-store',
        signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err
      throw toApiError(0, null)
    }
    noteRetries(Number(res.headers.get('x-collabdocs-retries') ?? 0))

    if (!res.ok) {
      const parsed = await res.json().catch(() => null)
      throw toApiError(res.status, parsed)
    }
    if (res.status === 204) return undefined as T
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
    finishSlow.forEach((f) => f())
  }
}

const enc = encodeURIComponent

export const api = {
  health: () => request<HealthStatus>('GET', '/health'),

  listDocuments: (search?: string, signal?: AbortSignal) =>
    request<{ documents: DocumentSummary[]; count: number }>(
      'GET', `/documents${search?.trim() ? `?search=${enc(search.trim())}` : ''}`, undefined, signal),
  createDocument: (input: CreateDocumentInput) =>
    request<{ document: Document }>('POST', '/documents', input),
  getDocument: (id: string) => request<{ document: Document }>('GET', `/documents/${enc(id)}`),
  updateDocument: (id: string, input: UpdateDocumentInput) =>
    request<{ document: Document }>('PUT', `/documents/${enc(id)}`, input),
  deleteDocument: (id: string) => request<void>('DELETE', `/documents/${enc(id)}`),

  listVersions: (id: string) => request<{ versions: VersionSummary[] }>('GET', `/documents/${enc(id)}/versions`),
  getVersion: (id: string, versionId: string) =>
    request<{ version: Version }>('GET', `/documents/${enc(id)}/versions/${enc(versionId)}`),
  createVersion: (id: string, label?: string) =>
    request<{ version: VersionSummary }>('POST', `/documents/${enc(id)}/versions`, { label }),

  listCollaborators: (id: string) =>
    request<{ collaborators: Collaborator[]; total: number }>('GET', `/documents/${enc(id)}/collaborators`),
  addCollaborator: (id: string, email: string, role: InviteRole) =>
    request<{ collaborator: Collaborator }>('POST', `/documents/${enc(id)}/collaborators`, { email, role }),
  updateCollaborator: (id: string, collaboratorId: string, role: InviteRole) =>
    request<{ collaborator: Collaborator }>('PATCH', `/documents/${enc(id)}/collaborators/${enc(collaboratorId)}`, { role }),
  removeCollaborator: (id: string, collaboratorId: string) =>
    request<void>('DELETE', `/documents/${enc(id)}/collaborators/${enc(collaboratorId)}`),

  createInvite: (id: string, role: InviteRole, expiresInHours?: number) =>
    request<{ invite: CreatedInvite }>('POST', `/documents/${enc(id)}/invites`, { role, expiresInHours }),
  listInvites: (id: string) => request<{ invites: InviteSummary[] }>('GET', `/documents/${enc(id)}/invites`),
  revokeInvite: (id: string, inviteId: string) =>
    request<void>('DELETE', `/documents/${enc(id)}/invites/${enc(inviteId)}`),

  getInvite: (token: string) => request<InvitePreview>('GET', `/invites/${enc(token)}`),
  acceptInvite: (token: string) =>
    request<{ document_id: string; role: string }>('POST', `/invites/${enc(token)}/accept`),

  seedDemo: () => request<{ created: number }>('POST', '/demo/seed'),
}

/** Token de colaboração (rota do próprio Next, não passa pelo proxy .NET). */
export async function fetchCollabToken(docId: string, signal?: AbortSignal): Promise<CollabTokenResponse> {
  let res: Response
  try {
    res = await fetch(`/api/collab-token?docId=${enc(docId)}`, { cache: 'no-store', credentials: 'same-origin', signal })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw toApiError(0, null)
  }
  if (!res.ok) throw toApiError(res.status, await res.json().catch(() => null))
  return (await res.json()) as CollabTokenResponse
}
