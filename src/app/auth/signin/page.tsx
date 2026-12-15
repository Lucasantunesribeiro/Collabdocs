import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import SignInView from './SignInView'

export const metadata: Metadata = { title: 'Entrar' }

type Props = { searchParams: Promise<{ callbackUrl?: string; demo?: string }> }

// Só aceita caminho interno como destino (evita redirecionamento aberto).
const safeCallback = (url?: string) => (url && url.startsWith('/') && !url.startsWith('//') ? url : '/dashboard')

export default async function SignInPage({ searchParams }: Props) {
  const { callbackUrl, demo } = await searchParams
  const target = safeCallback(callbackUrl)
  const session = await getServerSession(authOptions)
  if (session) redirect(target)
  return <SignInView callbackUrl={target} autoGuest={demo === '1'} />
}
