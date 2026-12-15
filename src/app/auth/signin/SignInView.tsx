'use client'

import { Logo, LangSwitch, ThemeToggle } from '@/components/AppHeader'
import SignInButtons from '@/components/SignInButtons'
import { useT } from '@/i18n/provider'

export default function SignInView({ callbackUrl, autoGuest }: { callbackUrl: string; autoGuest: boolean }) {
  const { t } = useT()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2">
        <Logo />
        <div className="flex items-center gap-2"><LangSwitch /><ThemeToggle /></div>
      </header>
      <main id="conteudo" className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="card w-full max-w-sm animate-rise p-6 sm:p-8">
          <h1 className="text-2xl font-semibold">{t('signin.title')}</h1>
          <p className="mb-6 mt-2 text-sm text-muted">{t('signin.lead')}</p>
          <SignInButtons callbackUrl={callbackUrl} autoGuest={autoGuest} />
        </div>
      </main>
    </div>
  )
}
