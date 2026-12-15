/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV !== 'production'

// Origem do Worker de colaboração (WebSocket + health). Só o host entra na CSP.
function collabOrigins() {
  const raw = process.env.NEXT_PUBLIC_COLLAB_URL
  if (!raw) return isDev ? ['ws://localhost:*', 'http://localhost:*'] : ['wss:']
  try {
    const u = new URL(raw)
    const secure = u.protocol === 'https:' || u.protocol === 'wss:'
    const http = `${secure ? 'https' : 'http'}://${u.host}`
    const ws = `${secure ? 'wss' : 'ws'}://${u.host}`
    return [http, ws]
  } catch {
    return isDev ? ['ws://localhost:*'] : ['wss:']
  }
}

// O Next injeta scripts inline para hidratar; sem nonce por requisição (que
// forçaria renderização dinâmica total), 'unsafe-inline' é o mínimo necessário.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${collabOrigins().join(' ')}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
]

const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  async redirects() {
    // A antiga página estática de demonstração virou entrada de visitante.
    return [{ source: '/document/demo', destination: '/auth/signin?demo=1', permanent: false }]
  },
}

module.exports = nextConfig
