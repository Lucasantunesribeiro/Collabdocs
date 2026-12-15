import type { Metadata } from 'next'
import AuthErrorView from './AuthErrorView'

export const metadata: Metadata = { title: 'Erro ao entrar' }

type Props = { searchParams: Promise<{ error?: string }> }

export default async function AuthErrorPage({ searchParams }: Props) {
  const { error } = await searchParams
  return <AuthErrorView code={error ?? 'Default'} />
}
