import 'next-auth'
import 'next-auth/jwt'

export type AuthProvider = 'github' | 'google' | 'guest'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      name: string
      email: string
      image?: string
      provider?: AuthProvider
    }
  }

  interface User {
    id: string
    name: string
    email: string
    image?: string
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    provider?: AuthProvider
  }
}
