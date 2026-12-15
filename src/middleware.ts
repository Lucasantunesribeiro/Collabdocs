import { withAuth } from 'next-auth/middleware'

// Protege só as rotas autenticadas. Sem sessão, redireciona para /auth/signin
// (com callbackUrl). /document/demo é tratado por redirect em next.config.js.
export default withAuth({
  pages: { signIn: '/auth/signin' },
})

export const config = {
  matcher: ['/dashboard/:path*', '/document/:path*', '/invite/:path*'],
}
