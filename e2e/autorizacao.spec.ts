import { test, expect } from '@playwright/test'
import {
  ESPERA_SERVIDOR,
  aceitarConvite,
  criarDocumento,
  fecharTodos,
  gerarConvite,
  novoVisitante,
  tituloUnico,
  type Visitante,
} from './helpers'

/**
 * Autorização entre dois visitantes. A (dono) cria um documento privado; B não tem acesso
 * até aceitar um convite de leitor. Regras do contrato (docs/CONTRATOS_2026-12.md):
 * documento privado sem acesso => 404 (não revela que existe); leitor editando => 403.
 *
 * Os testes são em série e compartilham A, B e o documento (criados uma vez só).
 */

test.describe('Autorização', () => {
  test.describe.configure({ mode: 'serial' })

  let a: Visitante
  let b: Visitante
  let idDeA = ''
  let tituloDeA = ''

  test.beforeAll(async ({ browser }, testInfo) => {
    testInfo.setTimeout(180_000)
    const baseURL = testInfo.project.use.baseURL
    a = await novoVisitante(browser, baseURL)
    b = await novoVisitante(browser, baseURL)
    tituloDeA = tituloUnico('E2E privado')
    idDeA = await criarDocumento(a.page, tituloDeA)
  })

  test.afterAll(async () => {
    await fecharTodos(a, b)
  })

  test('sem convite, B vê "não encontrado" ou "sem permissão", nunca tela em branco', async () => {
    await b.page.goto(`/document/${encodeURIComponent(idDeA)}`, { timeout: ESPERA_SERVIDOR })
    await expect(
      b.page.getByRole('heading', { level: 1, name: /^(Documento não encontrado|Sem permissão)$/ }),
    ).toBeVisible({ timeout: ESPERA_SERVIDOR })
    await expect(b.page.getByRole('link', { name: 'Voltar aos documentos' })).toBeVisible()
    // O título do documento de A não pode vazar para B.
    await expect(b.page.getByText(tituloDeA)).toHaveCount(0)
  })

  test('sem convite, a API responde 404 para B', async () => {
    const resposta = await b.page.request.get(`/api/dotnet/documents/${encodeURIComponent(idDeA)}`)
    expect(resposta.status()).toBe(404)
    expect(await resposta.text()).not.toContain(tituloDeA)
  })

  test('sem convite, B não recebe token de colaboração (403 ou 404)', async () => {
    const resposta = await b.page.request.get(`/api/collab-token?docId=${encodeURIComponent(idDeA)}`)
    expect([403, 404]).toContain(resposta.status())
    expect(await resposta.text()).not.toMatch(/"token"\s*:/)
  })

  test('como leitor, B lê mas não altera nem exclui (403)', async () => {
    const link = await gerarConvite(a.page, 'viewer')
    await aceitarConvite(b.page, link)

    const caminho = `/api/dotnet/documents/${encodeURIComponent(idDeA)}`
    const leitura = await b.page.request.get(caminho)
    expect(leitura.status(), 'leitor deve conseguir ler').toBe(200)

    const edicao = await b.page.request.put(caminho, { data: { title: 'tentativa do leitor' } })
    expect(edicao.status(), 'leitor não pode editar').toBe(403)

    const exclusao = await b.page.request.delete(caminho)
    expect(exclusao.status(), 'só o dono pode excluir').toBe(403)

    // Do lado de A, nada mudou.
    const doDono = await a.page.request.get(caminho)
    expect(doDono.status()).toBe(200)
    const corpo = (await doDono.json()) as { document?: { title?: string } }
    expect(corpo.document?.title).toBe(tituloDeA)
  })
})
