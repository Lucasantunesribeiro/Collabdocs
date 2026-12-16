import { test, expect, type ConsoleMessage } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { ESPERA_SERVIDOR } from './helpers'

/**
 * Páginas públicas (sem login). Todos os testes daqui rodam no smoke de produção
 * (@producao) e também no projeto móvel do playwright.config.ts.
 */

/**
 * Recurso que ainda não existe no repositório: o GIF da landing "será gravado depois"
 * (comentário em LandingView.tsx). O 404 dele não conta como erro de console.
 * Quando o GIF for adicionado, esta exceção pode sair.
 */
const RECURSOS_PENDENTES = [/\/demo\/colaboracao\.gif/]

function ehRuidoConhecido(msg: ConsoleMessage): boolean {
  const url = msg.location().url ?? ''
  return RECURSOS_PENDENTES.some((re) => re.test(url))
}

test.describe('Páginas públicas', () => {
  test('landing carrega sem erros de console, com título e chamadas para entrar @producao', async ({ page }) => {
    const erros: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !ehRuidoConhecido(msg)) erros.push(msg.text())
    })
    page.on('pageerror', (err) => erros.push(`pageerror: ${err.message}`))

    const resposta = await page.goto('/', { timeout: ESPERA_SERVIDOR })
    expect(resposta?.status(), 'a landing deve responder 200').toBe(200)
    await page.waitForLoadState('load')

    await expect(page).toHaveTitle(/CollabDocs/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Escreva junto, no mesmo documento, ao mesmo tempo.' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Experimentar como visitante' }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Entrar com uma conta' })).toHaveAttribute('href', /\/auth\/signin/)

    expect(erros, `erros de console na landing:\n${erros.join('\n')}`).toEqual([])
  })

  test('página de login mostra GitHub, Google e o botão de visitante @producao', async ({ page }) => {
    await page.goto('/auth/signin', { timeout: ESPERA_SERVIDOR })
    await expect(page).toHaveTitle(/Entrar · CollabDocs/)
    const visitante = page.getByRole('button', { name: 'Entrar como visitante (demo)' })
    await expect(visitante).toBeVisible()
    await expect(visitante).toBeEnabled()
    await expect(page.getByText('Cria uma conta temporária com documentos de exemplo.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuar com GitHub' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continuar com Google' })).toBeVisible()
  })

  test('endereço inexistente mostra página 404 amigável @producao', async ({ page }) => {
    const resposta = await page.goto(`/pagina-que-nao-existe-${Date.now()}`, { timeout: ESPERA_SERVIDOR })
    expect(resposta?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeVisible()
    await expect(page.getByText('O endereço não existe ou o documento foi movido.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ir para o início' })).toHaveAttribute('href', '/')
  })

  for (const rota of ['/', '/auth/signin']) {
    test(`acessibilidade (axe WCAG 2 A/AA) sem violações sérias ou críticas em ${rota} @producao`, async ({ page }) => {
      await page.goto(rota, { timeout: ESPERA_SERVIDOR })
      await page.waitForLoadState('load')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const graves = resultado.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      const resumo = graves.map(
        (v) => `${v.impact} · ${v.id}: ${v.help} (${v.nodes.length} elemento(s): ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(' '))
          .join(' | ')})`,
      )
      expect(resumo, `violações de acessibilidade em ${rota}:\n${resumo.join('\n')}`).toEqual([])
    })
  }

  test('sem rolagem horizontal em tela de 360 px @producao', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    for (const rota of ['/', '/auth/signin']) {
      await page.goto(rota, { timeout: ESPERA_SERVIDOR })
      await page.waitForLoadState('load')
      const medidas = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      expect(
        medidas.scrollWidth,
        `${rota}: conteúdo com ${medidas.scrollWidth}px numa janela de ${medidas.clientWidth}px`,
      ).toBeLessThanOrEqual(medidas.clientWidth)
    }
  })
})
