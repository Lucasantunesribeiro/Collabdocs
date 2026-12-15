'use client'

import { SessionProvider } from 'next-auth/react'
import { ThemeProvider } from 'next-themes'
import type { ReactNode } from 'react'
import { I18nProvider } from '@/i18n/provider'
import type { Lang } from '@/i18n/lang'
import StatusBanners from '@/components/StatusBanners'

export default function Providers({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <I18nProvider initialLang={initialLang}>
        <SessionProvider refetchOnWindowFocus={false}>
          <StatusBanners />
          {children}
        </SessionProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}
