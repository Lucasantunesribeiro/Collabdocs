import type { Metadata, Viewport } from 'next'
import { Fraunces, Instrument_Sans } from 'next/font/google'
import { cookies } from 'next/headers'
import './globals.css'
import Providers from '@/components/Providers'
import { LANG_COOKIE, parseLang } from '@/i18n/lang'

const display = Fraunces({ subsets: ['latin'], variable: '--font-display', display: 'swap' })
const sans = Instrument_Sans({ subsets: ['latin'], variable: '--font-sans', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'CollabDocs — editor colaborativo de documentos', template: '%s · CollabDocs' },
  description: 'Escreva junto, no mesmo documento, ao mesmo tempo. Edição colaborativa em tempo real com papéis de acesso e histórico de versões.',
  icons: { icon: '/favicon.svg' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf8f4' },
    { media: '(prefers-color-scheme: dark)', color: '#141412' },
  ],
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = parseLang((await cookies()).get(LANG_COOKIE)?.value)
  return (
    <html lang={lang === 'pt' ? 'pt-BR' : 'en'} suppressHydrationWarning className={`${display.variable} ${sans.variable}`}>
      <body>
        <Providers initialLang={lang}>{children}</Providers>
      </body>
    </html>
  )
}
