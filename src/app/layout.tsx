import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Geist, Geist_Mono } from 'next/font/google'
import { cookies } from 'next/headers'
import './globals.css'
import Providers from '@/components/Providers'
import { LANG_COOKIE, parseLang } from '@/i18n/lang'

// Bricolage (títulos, com eixo óptico) + Geist (interface) + Geist Mono (rótulos, sem pré-carga: só aparece abaixo da dobra).
const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display', display: 'swap', axes: ['opsz'] })
const sans = Geist({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap', preload: false })

export const metadata: Metadata = {
  title: { default: 'CollabDocs — editor colaborativo de documentos', template: '%s · CollabDocs' },
  description: 'Escreva junto, no mesmo documento, ao mesmo tempo. Edição colaborativa em tempo real com papéis de acesso e histórico de versões.',
  icons: { icon: '/favicon.svg' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f5f0' },
    { media: '(prefers-color-scheme: dark)', color: '#100f0d' },
  ],
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = parseLang((await cookies()).get(LANG_COOKIE)?.value)
  return (
    <html lang={lang === 'pt' ? 'pt-BR' : 'en'} suppressHydrationWarning className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <Providers initialLang={lang}>{children}</Providers>
      </body>
    </html>
  )
}
