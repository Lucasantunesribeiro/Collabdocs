// Tipos da API .NET, exatamente como em docs/CONTRATOS_2026-12.md seção 3 (JSON em snake_case).

export type Role = 'owner' | 'editor' | 'viewer'
export type Visibility = 'private' | 'public'
export type InviteRole = 'editor' | 'viewer'

export interface DocumentSummary {
  id: string
  title: string
  excerpt: string
  visibility: Visibility
  role: Role
  owner_id: string
  owner_name: string | null
  version: number
  created_at: string
  updated_at: string
  collaborator_count: number
}

export interface Document extends Omit<DocumentSummary, 'excerpt'> {
  content: string
  yjs_state: string | null
}

export interface VersionSummary {
  id: string
  document_id: string
  version: number
  title: string
  label: string | null
  created_at: string
  created_by: string
  created_by_name: string
}

export interface Version extends VersionSummary {
  content: string
}

export interface Collaborator {
  id: string
  document_id: string
  user_id: string | null
  email: string
  name: string | null
  role: 'editor' | 'viewer'
  created_at: string
}

export interface InviteSummary {
  id: string
  role: InviteRole
  expires_at: string
  created_at: string
  uses: number
}

export interface CreatedInvite {
  id: string
  token: string
  role: InviteRole
  expires_at: string
}

export interface InvitePreview {
  document_id: string
  document_title: string
  role: InviteRole
  owner_name: string
  expires_at: string
}

export interface PermissionInfo {
  document_id: string
  role: Role
  title: string
}

export interface HealthStatus {
  status: string
  database: string
}

export interface ApiErrorBody {
  error: string
  code: string
}

// Corpos de requisição
export interface CreateDocumentInput {
  title: string
  content?: string
  visibility?: Visibility
}

export interface UpdateDocumentInput {
  title?: string
  content?: string
  yjsState?: string
  expectedVersion?: number
  snapshot?: boolean
}

export interface CollabTokenResponse {
  token: string
  role: Role
  url: string
}
