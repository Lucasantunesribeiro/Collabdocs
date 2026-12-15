import type { NextAuthOptions } from 'next-auth'
import GithubProvider from 'next-auth/providers/github'
import GoogleProvider from 'next-auth/providers/google'
import CredentialsProvider from 'next-auth/providers/credentials'
import { createGuestUser, isGuestId } from '@/lib/guest'

// Tipos em src/types/next-auth.d.ts. Nenhum token de acesso vai para o
// navegador: o proxy assina um token de API curto a cada requisição.

export const guestProvider = CredentialsProvider({
  id: 'guest',
  name: 'Entrar como visitante (demo)',
  credentials: {},
  async authorize() {
    return createGuestUser()
  },
})

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    }),
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID ?? '',
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
    }),
    guestProvider,
  ],
  pages: {
    signIn: '/auth/signin',
    error: '/auth/error',
  },
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 dias
  },
  callbacks: {
    async jwt({ token, user, account }) {
      if (account && user) {
        token.provider = isGuestId(user.id) ? 'guest' : (account.provider as 'github' | 'google')
        token.name = user.name ?? ''
        token.email = user.email ?? ''
        token.picture = user.image ?? ''
      }
      return token
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.sub ?? ''
        session.user.name = token.name ?? ''
        session.user.email = token.email ?? ''
        session.user.image = token.picture ?? undefined
        session.user.provider = token.provider ?? 'google'
      }
      return session
    },
    async signIn({ user }) {
      // Visitante tem e-mail sintético; OAuth precisa de e-mail válido.
      return !!user.email && user.email.includes('@')
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
}
