'use client'

import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Logo, LangSwitch, ThemeToggle } from '@/components/AppHeader'
import SignInButtons from '@/components/SignInButtons'
import { useT } from '@/i18n/provider'
import type { DictKey } from '@/i18n/pt'

const KNOWN = [
  'Configuration', 'AccessDenied', 'Verification', 'OAuthSignin', 'OAuthCallback', 'OAuthCreateAccount',
  'OAuthAccountNotLinked', 'Callback', 'SessionRequired', 'CredentialsSignin',
] as const

/** Código de erro do NextAuth -> chave do dicionário (desconhecido cai em Default). */
export function authErrorKey(code: string): DictKey {
  return (KNOWN as readonly string[]).includes(code) ? (`authError.${code}` as DictKey) : 'authError.Default'
}

export default function AuthErrorView({ code }: { code: string }) {
  const { t } = useT()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2">
        <Logo />
        <div className="flex items-center gap-2"><LangSwitch /><ThemeToggle /></div>
      </header>
      <main id="conteudo" className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="card w-full max-w-sm animate-rise p-6 sm:p-8">
          <AlertTriangle className="mb-3 text-warn" size={28} aria-hidden />
          <h1 className="text-2xl font-semibold">{t('authError.title')}</h1>
          <p role="alert" className="mb-6 mt-2 text-sm text-muted">{t(authErrorKey(code))}</p>
          <SignInButtons />
          <Link href="/auth/signin" className="btn-ghost mt-3 w-full">{t('authError.back')}</Link>
        </div>
      </main>
    </div>
  )
}
