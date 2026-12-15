import { test, expect } from '@playwright/test'
import {
  ESPERA_SERVIDOR,
  criarDocumento,
  esperarEditor,
  esperarSalvo,
  loginVisitante,
  tituloUnico,
} from './helpers'

/**
 * Ciclo de vida de um documento por um visitante: entrar, criar, renomear, buscar,
 * abrir, formatar, salvar, recarregar e excluir. Precisa da API .NET e do Worker no ar.
 */

test.describe('Documentos', () => {
  test('visitante cria, renomeia, busca, edita com formatação e exclui um documento @producao', async ({ page }) => {
    test.setTimeout(180_000)

    const titulo = tituloUnico('E2E documento')
    const marca = titulo.split(' ').pop() as string // parte única do título, usada na busca
    const novoTitulo = `${titulo} renomeado`
    let id = ''

    await test.step('entrar como visitante', async () => {
      await loginVisitante(page)
      await expect(
        page.getByText('Você está como visitante. Seus documentos são apagados após 24 horas.'),
      ).toBeVisible()
    })

    await test.step('criar documento', async () => {
      id = await criarDocumento(page, titulo)
      expect(id).not.toBe('')
    })

    await test.step('renomear pelo painel', async () => {
      await page.goto('/dashboard', { timeout: ESPERA_SERVIDOR })
      await expect(page.getByRole('link', { name: `Abrir ${titulo}`, exact: true })).toBeVisible({
        timeout: ESPERA_SERVIDOR,
      })
      await page.getByRole('button', { name: `Renomear: ${titulo}`, exact: true }).click()
      const campo = page.getByRole('textbox', { name: `Novo título de ${titulo}`, exact: true })
      await campo.fill(novoTitulo)
      await campo.press('Enter')
      await expect(page.getByRole('link', { name: `Abrir ${novoTitulo}`, exact: true })).toBeVisible()
    })

    await test.step('buscar e abrir', async () => {
      await page.getByRole('searchbox', { name: 'Buscar documentos' }).fill(marca)
      const resultados = page.getByRole('link', { name: /^Abrir / })
      await expect(resultados).toHaveCount(1)
      await expect(resultados).toHaveAccessibleName(`Abrir ${novoTitulo}`)
      await resultados.click()
      await page.waitForURL(new RegExp(`/document/${id}`), { timeout: ESPERA_SERVIDOR })
      await expect(page.getByRole('heading', { level: 1, name: novoTitulo, exact: true })).toBeVisible({
        timeout: ESPERA_SERVIDOR,
      })
    })

    const textoTitulo = `Seção ${marca}`
    const textoNegrito = `negrito ${marca}`
    const textoNormal = 'e texto comum depois.'

    await test.step('digitar texto com título e negrito', async () => {
      const area = await esperarEditor(page, true)
      await area.click()
      const barra = page.getByRole('toolbar', { name: 'Formatação do texto' })
      await barra.getByRole('button', { name: 'Título 1' }).click()
      await page.keyboard.type(textoTitulo, { delay: 20 })
      await page.keyboard.press('Enter')
      await barra.getByRole('button', { name: 'Negrito' }).click()
      await page.keyboard.type(textoNegrito, { delay: 20 })
      await barra.getByRole('button', { name: 'Negrito' }).click()
      await page.keyboard.type(` ${textoNormal}`, { delay: 20 })

      await expect(area.locator('h1')).toHaveText(textoTitulo)
      await expect(area.locator('strong')).toHaveText(textoNegrito)
      await esperarSalvo(page)
    })

    await test.step('recarregar e conferir que o texto persistiu', async () => {
      await page.reload({ timeout: ESPERA_SERVIDOR })
      const area = await esperarEditor(page, true)
      await expect(area.locator('h1')).toHaveText(textoTitulo, { timeout: ESPERA_SERVIDOR })
      await expect(area.locator('strong')).toHaveText(textoNegrito)
      await expect(area).toContainText(textoNormal)
    })

    await test.step('excluir pelo painel', async () => {
      await page.goto('/dashboard', { timeout: ESPERA_SERVIDOR })
      await page.getByRole('button', { name: `Excluir: ${novoTitulo}`, exact: true }).click()
      const dialogo = page.getByRole('dialog', { name: 'Excluir documento?' })
      await expect(dialogo).toBeVisible()
      await dialogo.getByRole('button', { name: 'Excluir definitivamente' }).click()
      await expect(dialogo).toBeHidden()
      await expect(page.getByRole('link', { name: `Abrir ${novoTitulo}`, exact: true })).toHaveCount(0)

      const resposta = await page.request.get(`/api/dotnet/documents/${encodeURIComponent(id)}`)
      expect(resposta.status(), 'documento excluído não deve mais ser encontrado').toBe(404)
    })
  })

  test('busca sem resultado mostra "Nada encontrado"', async ({ page }) => {
    await loginVisitante(page)
    await page.getByRole('searchbox', { name: 'Buscar documentos' }).fill(`inexistente-${Date.now()}`)
    await expect(page.getByRole('heading', { name: 'Nada encontrado' })).toBeVisible({ timeout: ESPERA_SERVIDOR })
  })
})
