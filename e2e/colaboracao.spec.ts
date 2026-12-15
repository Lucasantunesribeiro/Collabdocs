import { test, expect, type Locator, type Page, type WebSocketRoute } from '@playwright/test'
import {
  aceitarConvite,
  criarDocumento,
  editor,
  esperarConectado,
  esperarEditor,
  fecharTodos,
  gerarConvite,
  novoVisitante,
  tituloUnico,
  type Visitante,
} from './helpers'

/**
 * Colaboração em tempo real com DOIS visitantes (dois contextos = duas sessões).
 * Precisa da API .NET e do Worker (WebSocket + Durable Object) no ar.
 *
 * Limite do Worker: 1000 mensagens por conexão a cada 10 s (workers/collaboration/limits.ts).
 * Com o cursor em ritmo controlado (src/components/editor/collabPacing.ts), cada tecla gera
 * ~1 mensagem; as frases digitadas com atraso ficam muito abaixo disso.
 */

const ESPERA_CONVERGIR = 30_000

/** Quantas pessoas ALÉM de mim estão no documento (a lista de presença exclui a própria pessoa). */
function presenca(page: Page) {
  return page.getByRole('list', { name: '1 pessoa no documento' })
}

test.describe('Colaboração em tempo real', () => {
  /**
   * Texto do documento sem os cursores remotos: o rótulo do cursor (nome da outra pessoa) fica
   * dentro do editor, então innerText puro nunca seria igual nos dois lados.
   */
  const textoSemCursores = (ed: Locator) =>
    ed.evaluate((el) => {
      const copia = el.cloneNode(true) as HTMLElement
      copia.querySelectorAll('.cd-caret').forEach((c) => c.remove())
      return copia.textContent ?? ''
    })

  test('duas pessoas digitam ao mesmo tempo e os dois editores terminam iguais', async ({ browser, baseURL }) => {
    test.setTimeout(240_000)
    let a: Visitante | undefined
    let b: Visitante | undefined
    try {
      a = await novoVisitante(browser, baseURL)
      b = await novoVisitante(browser, baseURL)
      const pa = a.page
      const pb = b.page

      const id = await criarDocumento(pa, tituloUnico('E2E colaboração'))
      const edA = await esperarEditor(pa, true)
      await esperarConectado(pa)
      const base = 'Texto base.'
      await edA.click()
      await pa.keyboard.type(base, { delay: 40 })

      const link = await gerarConvite(pa, 'editor')
      await aceitarConvite(pb, link)
      await expect(pb).toHaveURL(new RegExp(`/document/${id}`))
      const edB = await esperarEditor(pb, true)
      await esperarConectado(pb)
      await expect(edB).toContainText(base, { timeout: ESPERA_CONVERGIR })

      // Presença: cada um vê a outra pessoa na barra de status.
      await expect(presenca(pa)).toBeVisible({ timeout: ESPERA_CONVERGIR })
      await expect(presenca(pa).getByRole('listitem')).toHaveCount(1)
      await expect(presenca(pb)).toBeVisible({ timeout: ESPERA_CONVERGIR })

      // A escreve no fim do parágrafo; B, no começo. Posições diferentes, ao mesmo tempo.
      await edA.click()
      await pa.keyboard.press('Control+End')
      await edB.click()
      await pb.keyboard.press('Control+Home')

      const frasesA = ['ana-um', 'ana-dois', 'ana-tres']
      const frasesB = ['bia-um', 'bia-dois', 'bia-tres']
      for (let rodada = 0; rodada < frasesA.length; rodada++) {
        await Promise.all([
          pa.keyboard.type(` ${frasesA[rodada]}`, { delay: 90 }),
          pb.keyboard.type(`${frasesB[rodada]} `, { delay: 70 }),
        ])
        // Pausa curta entre rodadas para intercalar as mensagens no Worker.
        await pa.waitForTimeout(200)
      }

      // O cursor remoto de B aparece no editor de A (classe de extensions.ts).
      await expect(pa.locator('.cd-caret').first()).toBeAttached({ timeout: ESPERA_CONVERGIR })

      const todas = [base, ...frasesA, ...frasesB]
      await expect
        .poll(
          async () => {
            const [ta, tb] = await Promise.all([textoSemCursores(edA), textoSemCursores(edB)])
            const faltamEmA = todas.filter((f) => !ta.includes(f))
            const faltamEmB = todas.filter((f) => !tb.includes(f))
            return { iguais: ta === tb, faltamEmA, faltamEmB }
          },
          { timeout: ESPERA_CONVERGIR, message: 'os dois editores devem convergir para o mesmo texto' },
        )
        .toEqual({ iguais: true, faltamEmA: [], faltamEmB: [] })
    } finally {
      await fecharTodos(a, b)
    }
  })

  test('conexão cortada com 4429 no meio da digitação reconecta e não perde texto', async ({ browser, baseURL }) => {
    test.setTimeout(240_000)
    let a: Visitante | undefined
    let b: Visitante | undefined
    try {
      a = await novoVisitante(browser, baseURL)
      b = await novoVisitante(browser, baseURL)
      const pa = a.page
      const pb = b.page

      // Intermediário no WebSocket de A: repassa tudo ao Worker e deixa o teste cortar a conexão
      // do lado do navegador com o mesmo código que o Worker usa para enxurrada de mensagens.
      const conexoes: Array<{ ws: WebSocketRoute; abertaEm: number }> = []
      await pa.routeWebSocket(/\/parties\/collab-sessions\//, (ws) => {
        ws.connectToServer()
        conexoes.push({ ws, abertaEm: Date.now() })
      })
      // A rota só vale para páginas carregadas depois do registro; o login já carregou uma.
      await pa.goto('/dashboard')

      const id = await criarDocumento(pa, tituloUnico('E2E reconexão'))
      const edA = await esperarEditor(pa, true)
      await esperarConectado(pa)
      const link = await gerarConvite(pa, 'editor')
      await aceitarConvite(pb, link)
      await expect(pb).toHaveURL(new RegExp(`/document/${id}`))
      const edB = await esperarEditor(pb, true)
      await esperarConectado(pb)

      const antes = 'antes-da-queda'
      const durante = ' durante-a-queda-sem-rede'
      const depois = ' depois-de-voltar'
      await edA.click()
      await pa.keyboard.type(antes, { delay: 40 })
      await expect(edB).toContainText(antes, { timeout: ESPERA_CONVERGIR })

      // Corta no meio da digitação: o texto de `durante` é digitado com a conexão caída.
      const total = conexoes.length
      const digitando = pa.keyboard.type(durante, { delay: 80 })
      await pa.waitForTimeout(500)
      const cortadaEm = Date.now()
      await conexoes[total - 1].ws.close({ code: 4429, reason: 'excesso de mensagens' })
      await expect(pa.getByText('Reconectando…', { exact: true })).toBeVisible({ timeout: 5_000 })
      await digitando

      // Volta sozinho, sem virar "sem permissão", depois de esperar o backoff (2 a 4 s para 4429).
      await expect.poll(() => conexoes.length, { timeout: ESPERA_CONVERGIR }).toBeGreaterThan(total)
      expect(conexoes[total].abertaEm - cortadaEm).toBeGreaterThanOrEqual(1_500)
      await esperarConectado(pa)
      await expect(pa.getByText('Sem permissão')).toHaveCount(0)

      await pa.keyboard.type(depois, { delay: 40 })

      const esperado = antes + durante + depois
      await expect
        .poll(
          async () => {
            const [ta, tb] = await Promise.all([textoSemCursores(edA), textoSemCursores(edB)])
            return { a: ta.includes(esperado), b: tb.includes(esperado), iguais: ta === tb }
          },
          { timeout: ESPERA_CONVERGIR, message: 'nenhum texto digitado durante a queda pode se perder' },
        )
        .toEqual({ a: true, b: true, iguais: true })
    } finally {
      await fecharTodos(a, b)
    }
  })

  test('cada tecla gera ~1 mensagem no WebSocket, não 2 (cursor em ritmo controlado)', async ({ browser, baseURL }) => {
    test.setTimeout(180_000)
    let a: Visitante | undefined
    try {
      a = await novoVisitante(browser, baseURL)
      const pa = a.page
      let enviadas = 0
      pa.on('websocket', (ws) => {
        if (ws.url().includes('/parties/collab-sessions/')) ws.on('framesent', () => enviadas++)
      })
      await criarDocumento(pa, tituloUnico('E2E mensagens por tecla'))
      const ed = await esperarEditor(pa, true)
      await esperarConectado(pa)
      await ed.click()
      await pa.waitForTimeout(1_000)

      const frase = 'trinta-teclas-medidas-uma-a-um'
      const antes = enviadas
      await pa.keyboard.type(frase, { delay: 80 })
      await pa.waitForTimeout(1_000) // deixa sair a posição final do cursor
      const porTecla = (enviadas - antes) / frase.length
      // Sem o ritmo controlado seriam ~2 (atualização do documento + cursor) por tecla.
      expect(porTecla).toBeLessThanOrEqual(1.3)
    } finally {
      await fecharTodos(a)
    }
  })

  test('leitor convidado não consegue editar e o dono não vê mudança', async ({ browser, baseURL }) => {
    test.setTimeout(240_000)
    let a: Visitante | undefined
    let b: Visitante | undefined
    try {
      a = await novoVisitante(browser, baseURL)
      b = await novoVisitante(browser, baseURL)
      const pa = a.page
      const pb = b.page

      await criarDocumento(pa, tituloUnico('E2E leitor'))
      const edA = await esperarEditor(pa, true)
      await esperarConectado(pa)
      const textoDono = 'Texto do dono.'
      await edA.click()
      await pa.keyboard.type(textoDono, { delay: 40 })

      const link = await gerarConvite(pa, 'viewer')
      await aceitarConvite(pb, link)

      // Para o leitor: editor sem edição, sem barra de formatação, aviso de somente leitura.
      const edB = await esperarEditor(pb, false)
      await expect(pb.getByText('Somente leitura').first()).toBeVisible()
      await expect(pb.getByRole('toolbar', { name: 'Formatação do texto' })).toHaveCount(0)
      await expect(edB).toContainText(textoDono, { timeout: ESPERA_CONVERGIR })

      // Tentativa de digitar: nada muda no editor do leitor.
      const antes = await edB.innerText()
      const tentativa = 'invasao-do-leitor'
      await edB.click({ force: true })
      await pb.keyboard.type(tentativa, { delay: 30 })
      await expect(edB).not.toContainText(tentativa)
      expect(await edB.innerText()).toBe(antes)

      // Prova de que o canal está vivo: o dono escreve e o leitor recebe.
      // Só depois disso conferimos que nada do leitor chegou ao dono.
      const marcaDono = ' marca-do-dono'
      await edA.click()
      await pa.keyboard.press('Control+End')
      await pa.keyboard.type(marcaDono, { delay: 40 })
      await expect(edB).toContainText(marcaDono.trim(), { timeout: ESPERA_CONVERGIR })
      await expect(edA).not.toContainText(tentativa)
      await expect(editor(pa)).toContainText(textoDono)
    } finally {
      await fecharTodos(a, b)
    }
  })
})
