import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { signApiToken, signCollabToken, type CollabRole } from '@/lib/server/tokens'
import { fetchWithRetry, getDotnetApiUrl } from '@/lib/server/upstream'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const DOC_ID_RE = /^[a-zA-Z0-9-]{1,64}$/
const ROLES = new Set<CollabRole>(['owner', 'editor', 'viewer'])

const json = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(request: NextRequest) {
  const docId = request.nextUrl.searchParams.get('docId') ?? ''
  if (!DOC_ID_RE.test(docId)) return json(400, { error: 'Documento inválido.', code: 'DOCUMENTO_INVALIDO' })

  const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  if (!session?.sub) return json(401, { error: 'Sessão expirada. Entre novamente.', code: 'NAO_AUTENTICADO' })

  const base = getDotnetApiUrl()
  const collabUrl = process.env.NEXT_PUBLIC_COLLAB_URL
  if (!base || !collabUrl) return json(500, { error: 'Servidor sem colaboração configurada.', code: 'CONFIG_INVALIDA' })

  try {
    const apiToken = await signApiToken({
      sub: session.sub,
      email: session.email ?? undefined,
      name: session.name ?? undefined,
      provider: session.provider,
    })
    const { response } = await fetchWithRetry(`${base}/documents/${docId}/permission`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiToken}`, Accept: 'application/json' },
    })
    if (!response) return json(504, { error: 'O servidor não respondeu a tempo.', code: 'UPSTREAM_INDISPONIVEL' })
    if (response.status === 403 || response.status === 404) {
      return json(response.status, { error: 'Sem acesso a este documento.', code: response.status === 403 ? 'PROIBIDO' : 'NAO_ENCONTRADO' })
    }
    if (!response.ok) return json(502, { error: 'Falha ao consultar permissões.', code: 'UPSTREAM_ERRO' })

    const permission = (await response.json()) as { role?: CollabRole }
    if (!permission.role || !ROLES.has(permission.role)) {
      return json(502, { error: 'Resposta de permissão inválida.', code: 'UPSTREAM_ERRO' })
    }

    const token = await signCollabToken({
      sub: session.sub,
      name: session.name ?? undefined,
      docId,
      role: permission.role,
    })
    return json(200, { token, role: permission.role, url: collabUrl })
  } catch {
    console.error('[collab-token] falha ao emitir token', { docId })
    return json(500, { error: 'Não foi possível emitir o token.', code: 'ERRO_INTERNO' })
  }
}
