'use client'

// Último recurso: substitui o layout inteiro, então não pode depender de providers, fontes ou Tailwind.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#faf7f2', color: '#1c1917' }}>
        <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div role="alert" style={{ maxWidth: 420, textAlign: 'center' }}>
            <h1 style={{ fontSize: 24 }}>Algo deu errado</h1>
            <p style={{ color: '#57534e' }}>Houve um erro inesperado. Seus documentos estão seguros.</p>
            {error.digest && <p style={{ fontSize: 12, color: '#57534e' }}>Código de referência: {error.digest}</p>}
            <button
              type="button"
              onClick={reset}
              style={{ minHeight: 44, padding: '0 20px', borderRadius: 10, border: 0, background: '#0f5f5a', color: '#fff', fontSize: 16, cursor: 'pointer' }}
            >
              Tentar novamente
            </button>
          </div>
        </main>
      </body>
    </html>
  )
}
