import { test, expect, type Locator, type Page } from '@playwright/test'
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
 * Cuidado com o limite do Worker: 100 mensagens por conexão a cada 10 s
 * (workers/collaboration/limits.ts). Cada tecla gera ~2 mensagens (atualização do
 * documento + cursor), então as frases são curtas e digitadas com atraso.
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
