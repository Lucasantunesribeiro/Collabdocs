import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { signApiToken } from '@/lib/server/tokens'
import { sanitizeProxyPath } from '@/lib/server/proxy-path'
import { fetchWithRetry, getDotnetApiUrl } from '@/lib/server/upstream'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type RouteContext = { params: Promise<{ path: string[] }> }

const json = (status: number, error: string, code: string, extra?: HeadersInit) =>
  NextResponse.json({ error, code }, { status, headers: { 'Cache-Control': 'no-store', ...extra } })

async function proxy(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  const { path: segments } = await params
  const path = sanitizeProxyPath(segments)
  if (!path) return json(400, 'Caminho inválido.', 'CAMINHO_INVALIDO')

  const base = getDotnetApiUrl()
  if (!base) return json(500, 'Servidor sem API configurada.', 'API_NAO_CONFIGURADA')

  const headers: Record<string, string> = { Accept: 'application/json' }

  // Qualquer Authorization vindo do navegador é ignorado. /health é público.
  if (path !== 'health') {
    const session = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
    if (!session?.sub) return json(401, 'Sessão expirada. Entre novamente.', 'NAO_AUTENTICADO')
    try {
      headers.Authorization = `Bearer ${await signApiToken({
        sub: session.sub,
        email: session.email ?? undefined,
        name: session.name ?? undefined,
        provider: session.provider,
      })}`
    } catch {
      console.error('[proxy] segredo de assinatura ausente ou curto')
      return json(500, 'Servidor mal configurado.', 'CONFIG_INVALIDA')
    }
  }

  const method = request.method
  const init: RequestInit & { method: string } = { method, headers }
  if (method !== 'GET' && method !== 'HEAD') {
    const contentType = request.headers.get('content-type')
    if (contentType) headers['Content-Type'] = contentType
    init.body = await request.arrayBuffer()
  }

  const target = `${base}/${path}${request.nextUrl.search}`
  const { response, retries, error } = await fetchWithRetry(target, init)
  const retryHeader = { 'x-collabdocs-retries': String(retries) }

  if (!response) {
    console.error('[proxy] upstream indisponível', { path, method, error, retries })
    return json(504, 'O servidor não respondeu a tempo.', 'UPSTREAM_INDISPONIVEL', retryHeader)
  }

  const out: Record<string, string> = { 'Cache-Control': 'no-store', ...retryHeader }
  const type = response.headers.get('content-type')
  if (type) out['Content-Type'] = type
  const retryAfter = response.headers.get('retry-after')
  if (retryAfter) out['Retry-After'] = retryAfter

  if (response.status === 204 || response.status === 304 || method === 'HEAD') {
    return new NextResponse(null, { status: response.status, headers: out })
  }
  return new NextResponse(await response.arrayBuffer(), { status: response.status, headers: out })
}

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy
